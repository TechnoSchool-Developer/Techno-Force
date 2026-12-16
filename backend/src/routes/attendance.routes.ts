import { Router, Response } from 'express';
import { AuthRequest, authenticate } from '../middlewares/auth.middleware';
import { uploadMiddleware, saveCompressedImage } from '../services/storage.service';
import { query } from '../database/db';
import { config } from '../config/env';

const router = Router();

/**
 * POST /v1/attendance/check-in
 * Mandatory live camera photo of starting odometer + vehicle selection + GPS coordinates.
 */
router.post('/check-in', authenticate, uploadMiddleware.single('odometer_photo'), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const { vehicle_id, start_odometer_km, latitude, longitude, is_mock } = req.body;

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Odometer live photo is mandatory for check-in.' });
    }

    if (!start_odometer_km || !latitude || !longitude || !vehicle_id) {
      return res.status(400).json({ success: false, message: 'Vehicle, starting KM, and GPS location are required.' });
    }

    // Mock GPS Rejection
    if (is_mock === 'true' || is_mock === true) {
      await query(
        `INSERT INTO malpractice_alerts (user_id, alert_type, severity, latitude, longitude, details) 
         VALUES ($1, 'MOCK_GPS_DETECTED', 'CRITICAL', $2, $3, $4)`,
        [userId, latitude, longitude, JSON.stringify({ action: 'CHECK_IN_ATTEMPT', provider: 'MOCK_PROVIDER' })]
      );

      return res.status(400).json({
        success: false,
        code: 'MOCK_LOCATION_REJECTED',
        message: 'Security Alert: Mock location provider detected. Please disable fake GPS apps to check in.',
      });
    }

    // Check if user already has an active shift today
    const activeShift = await query(
      `SELECT id FROM attendance_shifts WHERE user_id = $1 AND shift_date = CURRENT_DATE AND check_out_time IS NULL`,
      [userId]
    );

    if (activeShift.rowCount > 0) {
      return res.status(400).json({ success: false, message: 'You already have an active shift in progress today.' });
    }

    // Compress photo and save to local disk (/data/uploads/odometer/)
    const photoUrl = await saveCompressedImage(req.file.buffer, 'odometer', `start_${req.user!.employee_code}`);

    // Insert shift record with PostGIS Point geometry
    const result = await query(
      `INSERT INTO attendance_shifts (
        user_id, shift_date, vehicle_id, check_in_time, 
        start_odometer_km, start_odometer_photo_url, 
        check_in_latitude, check_in_longitude, check_in_location
      ) VALUES (
        $1, CURRENT_DATE, $2, NOW(), 
        $3, $4, 
        $5, $6, ST_SetSRID(ST_MakePoint($6, $5), 4326)
      ) RETURNING id, shift_date, check_in_time, start_odometer_km, start_odometer_photo_url`,
      [userId, vehicle_id, parseFloat(start_odometer_km), photoUrl, parseFloat(latitude), parseFloat(longitude)]
    );

    return res.status(201).json({
      success: true,
      message: 'Attendance check-in successful. Shift is now active.',
      data: result.rows[0],
    });
  } catch (error: any) {
    console.error('[Attendance Check-in Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to record check-in.' });
  }
});

/**
 * POST /v1/attendance/check-out
 * Mandatory live camera photo of ending odometer + calculates GPS distance vs claimed KM.
 */
router.post('/check-out', authenticate, uploadMiddleware.single('odometer_photo'), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const { shift_id, end_odometer_km, latitude, longitude } = req.body;

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'Ending odometer photo is required for check-out.' });
    }

    if (!shift_id || !end_odometer_km || !latitude || !longitude) {
      return res.status(400).json({ success: false, message: 'Shift ID, end odometer reading, and location are required.' });
    }

    // Retrieve active shift
    const shiftResult = await query(
      `SELECT id, start_odometer_km, vehicle_id FROM attendance_shifts WHERE id = $1 AND user_id = $2`,
      [shift_id, userId]
    );

    if (shiftResult.rowCount === 0) {
      return res.status(404).json({ success: false, message: 'Active shift not found.' });
    }

    const shift = shiftResult.rows[0];
    const endKm = parseFloat(end_odometer_km);
    const startKm = parseFloat(shift.start_odometer_km);

    if (endKm < startKm) {
      return res.status(400).json({
        success: false,
        message: `End odometer reading (${endKm} KM) cannot be less than start reading (${startKm} KM).`,
      });
    }

    const claimedKm = endKm - startKm;

    // Calculate total GPS distance traveled using PostGIS spatial trajectory length
    const gpsDistanceResult = await query(
      `SELECT COALESCE(
        ST_Length(ST_MakeLine(geom ORDER BY recorded_at)::geography) / 1000.0, 
        0.0
      ) AS gps_km
      FROM location_telemetry 
      WHERE shift_id = $1`,
      [shift_id]
    );

    const gpsKm = parseFloat(gpsDistanceResult.rows[0]?.gps_km || '0.0');

    // Calculate discrepancy between odometer and GPS
    let discrepancyPercent = 0.0;
    if (gpsKm > 0) {
      discrepancyPercent = (Math.abs(claimedKm - gpsKm) / gpsKm) * 100.0;
    }

    let approvalStatus = 'PENDING';

    // Anti-malpractice rule: Flag shift if discrepancy exceeds threshold
    if (claimedKm > 5 && discrepancyPercent > config.antiMalpractice.maxKmTolerancePercent) {
      approvalStatus = 'FLAGGED';
      await query(
        `INSERT INTO malpractice_alerts (user_id, shift_id, alert_type, severity, details) 
         VALUES ($1, $2, 'ODOMETER_KM_MISMATCH', 'HIGH', $3)`,
        [
          userId,
          shift_id,
          JSON.stringify({
            claimed_km: claimedKm,
            gps_km: gpsKm,
            discrepancy_percent: discrepancyPercent.toFixed(1),
            start_km: startKm,
            end_km: endKm,
          }),
        ]
      );
    }

    // Save compressed photo to local disk
    const endPhotoUrl = await saveCompressedImage(req.file.buffer, 'odometer', `end_${req.user!.employee_code}`);

    // Update shift record
    const updated = await query(
      `UPDATE attendance_shifts SET
        check_out_time = NOW(),
        end_odometer_km = $1,
        end_odometer_photo_url = $2,
        check_out_latitude = $3,
        check_out_longitude = $4,
        check_out_location = ST_SetSRID(ST_MakePoint($4, $3), 4326),
        total_gps_calculated_km = $5,
        km_discrepancy_percentage = $6,
        approval_status = $7
       WHERE id = $8 RETURNING *`,
      [endKm, endPhotoUrl, parseFloat(latitude), parseFloat(longitude), gpsKm, discrepancyPercent, approvalStatus, shift_id]
    );

    return res.json({
      success: true,
      message: 'Attendance check-out successful. Shift concluded.',
      data: updated.rows[0],
    });
  } catch (error: any) {
    console.error('[Attendance Check-out Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to record check-out.' });
  }
});

/**
 * GET /v1/attendance/today
 * Returns the current day's active shift status for the representative.
 */
router.get('/today', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const result = await query(
      `SELECT s.*, v.registration_number, v.vehicle_type, v.per_km_rate 
       FROM attendance_shifts s
       LEFT JOIN vehicles v ON s.vehicle_id = v.id
       WHERE s.user_id = $1 AND s.shift_date = CURRENT_DATE 
       ORDER BY s.check_in_time DESC LIMIT 1`,
      [userId]
    );

    return res.json({
      success: true,
      data: result.rows[0] || null,
    });
  } catch (error: any) {
    console.error('[Attendance Status Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve attendance status.' });
  }
});

export default router;
