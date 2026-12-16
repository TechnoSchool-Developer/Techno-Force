import { Router, Response } from 'express';
import { AuthRequest, authenticate, authorize } from '../middlewares/auth.middleware';
import { uploadMiddleware, saveCompressedImage } from '../services/storage.service';
import { query } from '../database/db';

const router = Router();

/**
 * POST /v1/expenses/claim
 * Submit daily field travel/food expense with receipt camera upload.
 */
router.post('/claim', authenticate, uploadMiddleware.single('receipt_photo'), async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const { shift_id, expense_category, claimed_amount, notes } = req.body;

    if (!shift_id || !expense_category || !claimed_amount) {
      return res.status(400).json({ success: false, message: 'Shift ID, category, and amount are required.' });
    }

    let receiptUrl: string | null = null;
    if (req.file) {
      receiptUrl = await saveCompressedImage(req.file.buffer, 'receipts', `rec_${req.user!.employee_code}`);
    }

    const result = await query(
      `INSERT INTO expense_claims (
        user_id, shift_id, claim_date, expense_category, 
        claimed_amount, receipt_photo_url, notes, approval_status
      ) VALUES (
        $1, $2, CURRENT_DATE, $3, 
        $4, $5, $6, 'PENDING'
      ) RETURNING *`,
      [userId, shift_id, expense_category, parseFloat(claimed_amount), receiptUrl, notes || '']
    );

    return res.status(201).json({
      success: true,
      message: 'Expense claim submitted for approval.',
      data: result.rows[0],
    });
  } catch (error: any) {
    console.error('[Expense Claim Error]:', error);
    return res.status(500).json({ success: false, message: 'Failed to submit expense claim.' });
  }
});

/**
 * GET /v1/expenses/my-claims
 * Returns representative's recent expense claims.
 */
router.get('/my-claims', authenticate, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.user!.id;
    const result = await query(
      `SELECT * FROM expense_claims WHERE user_id = $1 ORDER BY created_at DESC LIMIT 50`,
      [userId]
    );

    return res.json({ success: true, data: result.rows });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: 'Failed to fetch claims.' });
  }
});

/**
 * POST /v1/expenses/review (Manager / Admin)
 * Approve or reject travel expense claims.
 */
router.post('/review', authenticate, authorize(['MANAGER', 'ADMIN']), async (req: AuthRequest, res: Response) => {
  try {
    const reviewerId = req.user!.id;
    const { claim_id, approval_status, approved_amount } = req.body;

    if (!claim_id || !['APPROVED', 'REJECTED'].includes(approval_status)) {
      return res.status(400).json({ success: false, message: 'Valid claim ID and status (APPROVED/REJECTED) required.' });
    }

    const result = await query(
      `UPDATE expense_claims SET 
        approval_status = $1, 
        approved_amount = $2, 
        reviewed_by = $3 
       WHERE id = $4 RETURNING *`,
      [approval_status, approved_amount ? parseFloat(approved_amount) : null, reviewerId, claim_id]
    );

    return res.json({ success: true, data: result.rows[0] });
  } catch (error: any) {
    return res.status(500).json({ success: false, message: 'Failed to review claim.' });
  }
});

export default router;
