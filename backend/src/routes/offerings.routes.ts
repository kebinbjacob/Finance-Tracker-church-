import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const createOfferingSchema = z.object({
  offering_date: z.string(),
  service_type: z.enum(['morning', 'evening', 'special', 'other']),
  service_name: z.string().min(2).max(150),
  collector_name: z.string().min(2).max(150),
  cash_amount: z.number().min(0).default(0),
  bank_transfer_amount: z.number().min(0).default(0),
  cheque_amount: z.number().min(0).default(0),
  other_amount: z.number().min(0).default(0),
  denominations: z.record(z.number()).optional(),
  financial_account_id: z.string().uuid(),
  fund_id: z.string().uuid(),
  remarks: z.string().optional().nullable(),
});

router.get('/', requirePermission('offerings.manage'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const result = await query(
    `SELECT os.*, oc.cash_amount, oc.bank_transfer_amount, oc.cheque_amount, oc.other_amount,
            oc.total_amount, oc.financial_account_id, oc.fund_id,
            fa.name AS account_name, f.name AS fund_name
     FROM offering_sessions os
     JOIN offering_collections oc ON oc.offering_session_id = os.id
     JOIN financial_accounts fa ON fa.id = oc.financial_account_id
     JOIN funds f ON f.id = oc.fund_id
     WHERE os.church_id = $1
     ORDER BY os.offering_date DESC, os.created_at DESC`,
    [churchId]
  );
  res.json({ offerings: result.rows });
});

router.post('/', requirePermission('offerings.manage'), async (req: Request, res: Response): Promise<void> => {
  const parsed = createOfferingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const totalAmount = d.cash_amount + d.bank_transfer_amount + d.cheque_amount + d.other_amount;
  if (totalAmount <= 0) {
    res.status(400).json({ error: 'Total offering amount must be greater than zero' });
    return;
  }

  const churchId = req.user!.churchId;
  const userId = req.user!.userId;

  const created = await withTransaction(async (tx) => {
    const year = new Date(d.offering_date).getFullYear();
    const countRes = await tx.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM offering_sessions WHERE church_id = $1',
      [churchId]
    );
    const nextNum = Number(countRes.rows[0]?.count || '0') + 1;
    const sessionRef = `OFF-${year}-${String(nextNum).padStart(4, '0')}`;

    const sessRes = await tx.query<{ id: string }>(
      `INSERT INTO offering_sessions (
        church_id, session_reference, offering_date, service_type, service_name,
        status, collector_name, remarks, created_by
      ) VALUES ($1, $2, $3::date, $4, $5, 'pending_verification', $6, $7, $8)
      RETURNING *`,
      [churchId, sessionRef, d.offering_date, d.service_type, d.service_name, d.collector_name, d.remarks ?? null, userId]
    );
    const session = sessRes.rows[0];

    await tx.query(
      `INSERT INTO offering_collections (
        church_id, offering_session_id, cash_amount, bank_transfer_amount, cheque_amount,
        other_amount, total_amount, denominations, financial_account_id, fund_id
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9, $10)`,
      [
        churchId,
        session.id,
        d.cash_amount,
        d.bank_transfer_amount,
        d.cheque_amount,
        d.other_amount,
        totalAmount,
        JSON.stringify(d.denominations || {}),
        d.financial_account_id,
        d.fund_id,
      ]
    );

    return session;
  });

  res.status(201).json({ offering: created });
});

router.post('/:id/verify', requirePermission('offerings.manage'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const userId = req.user!.userId;
  const sessionId = req.params.id;
  const verifierName = String(req.body.verifier_name || req.user!.fullName);

  await withTransaction(async (tx) => {
    const sessRes = await tx.query<{
      id: string;
      status: string;
      session_reference: string;
      offering_date: string;
      service_name: string;
    }>('SELECT id, status, session_reference, offering_date, service_name FROM offering_sessions WHERE id = $1 AND church_id = $2', [
      sessionId,
      churchId,
    ]);

    if (sessRes.rows.length === 0) throw new Error('Offering session not found');
    const sess = sessRes.rows[0];
    if (sess.status !== 'pending_verification') throw new Error('Session already verified or posted');

    const colRes = await tx.query<{ total_amount: string; financial_account_id: string; fund_id: string }>(
      'SELECT total_amount, financial_account_id, fund_id FROM offering_collections WHERE offering_session_id = $1',
      [sessionId]
    );
    const col = colRes.rows[0];

    await tx.query(
      `UPDATE offering_sessions
       SET status = 'posted', verifier_name = $1, verified_by = $2, verified_at = NOW()
       WHERE id = $3`,
      [verifierName, userId, sessionId]
    );

    const catRes = await tx.query<{ id: string }>(
      "SELECT id FROM income_categories WHERE church_id = $1 AND name = 'Sunday Offerings' LIMIT 1",
      [churchId]
    );
    if (catRes.rows.length > 0) {
      await tx.query(
        `INSERT INTO income_transactions (
          church_id, income_reference, transaction_date, source_type, income_category_id,
          amount, payment_method, financial_account_id, fund_id, entered_by, remarks
        ) VALUES ($1, $2, $3::date, 'offering', $4, $5, 'Mixed', $6, $7, $8, $9)`,
        [
          churchId,
          sess.session_reference,
          sess.offering_date,
          catRes.rows[0].id,
          Number(col.total_amount),
          col.financial_account_id,
          col.fund_id,
          userId,
          `Sunday Offering: ${sess.service_name}`,
        ]
      );
    }

    await tx.query(
      'UPDATE financial_accounts SET current_balance = current_balance + $1, updated_at = NOW() WHERE id = $2 AND church_id = $3',
      [Number(col.total_amount), col.financial_account_id, churchId]
    );

    await tx.query(
      `INSERT INTO audit_logs (church_id, user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, $2, 'OFFERING_VERIFIED_AND_POSTED', 'offering_sessions', $3, $4::jsonb)`,
      [churchId, userId, sessionId, JSON.stringify({ session_reference: sess.session_reference, total_amount: col.total_amount })]
    );
  });

  res.json({ message: 'Offering verified and posted' });
});

export default router;
