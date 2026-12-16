import { Router, Response } from 'express';
import { AuthRequest, authenticate, authorize } from '../middlewares/auth.middleware';
import { query } from '../database/db';

const router = Router();

/**
 * GET /v1/radar/live-positions
 * Live coordinates, speed, battery, and status of active sales representatives for the Web Command Center Map.
 */
router.get('/live-positions', authenticate, authorize(['MANAGER', 'ADMIN']), async (req: AuthRequest, res: Response) => {
  try {
    const result = await query(
      `SELECT DISTINCT ON (u.id)
        u.id AS user_id,
        u.employee_code,
        u.full_name,
        u.phone_number,
        s.id AS active_shift_id,
        s.check_in_time,
        s.start_odometer_km,
        s.start_odometer_photo_url,
        v.vehicle_type,
        v.registration_number,
        t.latitude,
        t.longitude,
        t.speed_kmh,
        t.battery_percentage,
        t.recorded_at,
        EXISTS (
          SELECT 1 FROM malpractice_alerts m 
          WHERE m.user_id = u.id AND m.is_resolved = FALSE AND m.created_at >= CURRENT_DATE
        ) AS has_unresolved_alerts
      FROM users u
      INNER JOIN attendance_shifts s ON s.user_id = u.id AND s.shift_date = CURRENT_DATE AND s.check_out_time IS NULL
      LEFT JOIN vehicles v ON s.vehicle_id = v.id
      LEFT JOIN location_telemetry t ON t.user_id = u.id AND t.shift_id = s.id
      WHERE u.role = 'SALES_REP'
      ORDER BY u.id, t.recorded_at DESC`
    );

    return res.json({ success: true, count: result.rowCount, data: result.rows });
  } catch (error: any) {
    console.error('[Radar Live Positions Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to retrieve live radar positions.' });
  }
});

/**
 * GET /v1/radar/alerts
 * Active fraud and malpractice alerts for Senior Management.
 */
router.get('/alerts', authenticate, authorize(['MANAGER', 'ADMIN']), async (req: AuthRequest, res: Response) => {
  try {
    const result = await query(
      `SELECT m.*, u.full_name, u.employee_code, u.phone_number 
       FROM malpractice_alerts m
       JOIN users u ON m.user_id = u.id
       WHERE m.is_resolved = FALSE
       ORDER BY m.created_at DESC LIMIT 100`
    );

    return res.json({ success: true, count: result.rowCount, data: result.rows });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: 'Failed to retrieve fraud alerts.' });
  }
});

/**
 * POST /v1/radar/resolve-alert
 * Resolve or dismiss a flagged alert with manager review notes.
 */
router.post('/resolve-alert', authenticate, authorize(['MANAGER', 'ADMIN']), async (req: AuthRequest, res: Response) => {
  try {
    const { alert_id, resolution_notes } = req.body;
    const result = await query(
      `UPDATE malpractice_alerts SET is_resolved = TRUE, resolution_notes = $1 WHERE id = $2 RETURNING *`,
      [resolution_notes || 'Reviewed and resolved by manager.', alert_id]
    );

    return res.json({ success: true, data: result.rows[0] });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: 'Failed to resolve alert.' });
  }
});

export default router;
