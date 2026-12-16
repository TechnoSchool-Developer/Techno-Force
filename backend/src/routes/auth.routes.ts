import { Router, Request, Response } from 'express';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { query } from '../database/db';
import { config } from '../config/env';

const router = Router();

/**
 * POST /v1/auth/login
 * Enforces device UUID binding for field sales reps.
 */
router.post('/login', async (req: Request, res: Response) => {
  try {
    const { employee_code, password, device_uuid, device_model } = req.body;

    if (!employee_code || !password) {
      return res.status(400).json({ success: false, message: 'Employee code and password are required.' });
    }

    const userResult = await query(
      `SELECT id, employee_code, full_name, phone_number, password_hash, role, device_uuid, is_active 
       FROM users WHERE employee_code = $1`,
      [employee_code]
    );

    if (userResult.rowCount === 0) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    const user = userResult.rows[0];

    if (!user.is_active) {
      return res.status(403).json({ success: false, message: 'Account is deactivated. Contact administrator.' });
    }

    const isValidPassword = await bcrypt.compare(password, user.password_hash);
    if (!isValidPassword) {
      return res.status(401).json({ success: false, message: 'Invalid credentials.' });
    }

    // Hardware device binding check for field sales reps
    if (user.role === 'SALES_REP' && device_uuid) {
      if (!user.device_uuid) {
        // First login: bind hardware UUID to this representative
        await query(
          `UPDATE users SET device_uuid = $1, device_model = $2, updated_at = NOW() WHERE id = $3`,
          [device_uuid, device_model || 'Unknown', user.id]
        );
      } else if (user.device_uuid !== device_uuid) {
        // Buddy punching prevention: device mismatch detected!
        await query(
          `INSERT INTO malpractice_alerts (user_id, alert_type, severity, details) 
           VALUES ($1, 'DEVICE_UNAUTHORIZED', 'HIGH', $2)`,
          [
            user.id,
            JSON.stringify({
              registered_device: user.device_uuid,
              attempted_device: device_uuid,
              attempted_model: device_model,
              ip: req.ip,
            }),
          ]
        );

        return res.status(403).json({
          success: false,
          code: 'DEVICE_MISMATCH',
          message: 'Device authorization failed. You are registered on another phone. Contact manager for device reset.',
        });
      }
    }

    const tokenPayload = {
      id: user.id,
      employee_code: user.employee_code,
      role: user.role,
      full_name: user.full_name,
    };

    const token = jwt.sign(tokenPayload, config.jwt.secret, { expiresIn: '8h' });

    return res.json({
      success: true,
      message: 'Login successful.',
      data: {
        token,
        user: {
          id: user.id,
          employee_code: user.employee_code,
          full_name: user.full_name,
          role: user.role,
        },
      },
    });
  } catch (error: any) {
    console.error('[Auth Error]:', error);
    return res.status(500).json({ success: false, message: 'Internal server error.' });
  }
});

export default router;
