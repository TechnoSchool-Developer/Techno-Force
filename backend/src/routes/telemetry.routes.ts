import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middlewares/auth.middleware';
import { query } from '../database/db';
import { cacheSet, cacheGet } from '../database/redis';
import { config } from '../config/env';

const router = Router();

interface TelemetryPing {
  latitude: number;
  longitude: number;
  speed_kmh?: number;
  accuracy_meters?: number;
  battery_percentage?: number;
  is_charging?: boolean;
  is_mock_location?: boolean;
  recorded_at?: string;
}

/**
 * POST /v1/telemetry/ping-batch
 * Accepts batched GPS pings from the mobile background tracking worker.
 * Enforces anti-malpractice stationary dwell detection.
 */
router.post('/ping-batch', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const { shift_id, pings } = req.body as { shift_id: string; pings: TelemetryPing[] };

    if (!shift_id || !Array.isArray(pings) || pings.length === 0) {
      return res.status(400).json({ success: false, message: 'Shift ID and pings array are required.' });
    }

    // Process each ping
    for (const ping of pings) {
      const lat = ping.latitude;
      const lng = ping.longitude;
      const isMock = ping.is_mock_location === true;

      // Anti-cheat: Mock location detection
      if (isMock) {
        await query(
          `INSERT INTO malpractice_alerts (user_id, shift_id, alert_type, severity, latitude, longitude, details) 
           VALUES ($1, $2, 'MOCK_GPS_DETECTED', 'CRITICAL', $3, $4, $5)`,
          [userId, shift_id, lat, lng, JSON.stringify({ source: 'BACKGROUND_TELEMETRY' })]
        );
        continue;
      }

      // Insert raw location into PostGIS
      await query(
        `INSERT INTO location_telemetry (
          user_id, shift_id, recorded_at, latitude, longitude, geom, 
          speed_kmh, accuracy_meters, battery_percentage, is_charging, is_mock_location
        ) VALUES (
          $1, $2, COALESCE($3, NOW()), $4, $5, ST_SetSRID(ST_MakePoint($5, $4), 4326),
          $6, $7, $8, $9, $10
        )`,
        [
          userId,
          shift_id,
          ping.recorded_at ? new Date(ping.recorded_at) : new Date(),
          lat,
          lng,
          ping.speed_kmh || 0.0,
          ping.accuracy_meters || 5.0,
          ping.battery_percentage || 100,
          ping.is_charging || false,
          false,
        ]
      );

      // Evaluate Stationary Dwell Detection (> 2 hours in same location)
      await evaluateStationaryDwell(userId, shift_id, lat, lng);
    }

    return res.json({ success: true, count: pings.length });
  } catch (error: any) {
    console.error('[Telemetry Batch Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to process telemetry batch.' });
  }
});

/**
 * Evaluates whether a representative has stayed within 50m of the same spot for 2+ hours.
 */
async function evaluateStationaryDwell(userId: string, shiftId: string, lat: number, lng: number) {
  const dwellKey = `dwell:${userId}`;
  const rawData = await cacheGet(dwellKey);

  const now = Date.now();

  if (!rawData) {
    // First observation at this spot
    await cacheSet(dwellKey, JSON.stringify({ lat, lng, firstSeen: now, lastSeen: now, alerted: false }), 86400);
    return;
  }

  const dwellInfo = JSON.parse(rawData);

  // Compute distance between previous spot and current ping (Haversine formula)
  const distMeters = calculateHaversineDistance(dwellInfo.lat, dwellInfo.lng, lat, lng);

  if (distMeters <= config.antiMalpractice.stationaryRadiusMeters) {
    // Still within 50m radius
    const dwellDurationMinutes = (now - dwellInfo.firstSeen) / (1000 * 60);

    // If stationary > 120 minutes and not yet alerted
    if (dwellDurationMinutes >= config.antiMalpractice.stationaryMinutes && !dwellInfo.alerted) {
      // Check if user is currently at an approved client school meeting
      const activeVisit = await query(
        `SELECT id, school_id FROM client_visits 
         WHERE user_id = $1 AND shift_id = $2 AND departure_time IS NULL`,
        [userId, shiftId]
      );

      if (activeVisit.rowCount === 0) {
        // Not at an active school meeting: TRIGGER 2-HOUR IDLE FRAUD ALERT
        await query(
          `INSERT INTO malpractice_alerts (user_id, shift_id, alert_type, severity, latitude, longitude, details) 
           VALUES ($1, $2, 'STATIONARY_2_HOURS', 'HIGH', $3, $4, $5)`,
          [
            userId,
            shiftId,
            lat,
            lng,
            JSON.stringify({
              duration_minutes: Math.round(dwellDurationMinutes),
              radius_meters: config.antiMalpractice.stationaryRadiusMeters,
              location_lat: lat,
              location_lng: lng,
            }),
          ]
        );

        dwellInfo.alerted = true;
      }
    }

    dwellInfo.lastSeen = now;
    await cacheSet(dwellKey, JSON.stringify(dwellInfo), 86400);
  } else {
    // Representative moved beyond 50m: Reset dwell timer
    await cacheSet(dwellKey, JSON.stringify({ lat, lng, firstSeen: now, lastSeen: now, alerted: false }), 86400);
  }
}

function calculateHaversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371e3; // Earth radius in meters
  const phi1 = (lat1 * Math.PI) / 180;
  const phi2 = (lat2 * Math.PI) / 180;
  const deltaPhi = ((lat2 - lat1) * Math.PI) / 180;
  const deltaLambda = ((lon2 - lon1) * Math.PI) / 180;

  const a =
    Math.sin(deltaPhi / 2) * Math.sin(deltaPhi / 2) +
    Math.cos(phi1) * Math.cos(phi2) * Math.sin(deltaLambda / 2) * Math.sin(deltaLambda / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

  return R * c;
}

export default router;
