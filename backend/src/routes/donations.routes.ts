import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const createDonationSchema = z.object({
  transaction_date: z.string(),
  donor_name: z.string().optional().nullable(),
  donor_contact: z.string().optional().nullable(),
  is_anonymous: z.boolean().default(false),
  income_category_id: z.string().uuid(),
  fund_id: z.string().uuid(),
  amount: z.number().positive(),
  payment_method: z.string().min(1),
  reference_number: z.string().optional().nullable(),
  financial_account_id: z.string().uuid(),
  remarks: z.string().optional().nullable(),
});

router.get('/', requirePermission('donations.manage'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const result = await query(
    `SELECT it.*, ic.name AS category_name, f.name AS fund_name, f.is_restricted,
            fa.name AS account_name, d.name AS donor_name, d.contact AS donor_contact
     FROM income_transactions it
     JOIN income_categories ic ON ic.id = it.income_category_id
     JOIN funds f ON f.id = it.fund_id
     JOIN financial_accounts fa ON fa.id = it.financial_account_id
     LEFT JOIN donors d ON d.id = it.donor_id
     WHERE it.church_id = $1 AND it.source_type = 'donation'
     ORDER BY it.transaction_date DESC, it.created_at DESC`,
    [churchId]
  );
  res.json({ donations: result.rows });
});

router.post('/', requirePermission('donations.manage'), async (req: Request, res: Response): Promise<void> => {
  const parsed = createDonationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const churchId = req.user!.churchId;
  const userId = req.user!.userId;

  const created = await withTransaction(async (tx) => {
    let donorId: string | null = null;
    if (!d.is_anonymous && d.donor_name?.trim()) {
      const donorRes = await tx.query<{ id: string }>(
        `INSERT INTO donors (church_id, name, contact)
         VALUES ($1, $2, $3) RETURNING id`,
        [churchId, d.donor_name.trim(), d.donor_contact ?? null]
      );
      donorId = donorRes.rows[0].id;
    }

    const year = new Date(d.transaction_date).getFullYear();
    const countRes = await tx.query<{ count: string }>(
      "SELECT COUNT(*)::text AS count FROM income_transactions WHERE church_id = $1 AND source_type = 'donation'",
      [churchId]
    );
    const nextNum = Number(countRes.rows[0]?.count || '0') + 1;
    const ref = `DON-${year}-${String(nextNum).padStart(4, '0')}`;

    const txRes = await tx.query<{ id: string }>(
      `INSERT INTO income_transactions (
        church_id, income_reference, transaction_date, source_type, income_category_id,
        donor_id, is_anonymous, amount, payment_method, reference_number,
        financial_account_id, fund_id, entered_by, remarks
      ) VALUES ($1, $2, $3::date, 'donation', $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *`,
      [
        churchId,
        ref,
        d.transaction_date,
        d.income_category_id,
        donorId,
        d.is_anonymous,
        d.amount,
        d.payment_method,
        d.reference_number ?? null,
        d.financial_account_id,
        d.fund_id,
        userId,
        d.remarks ?? null,
      ]
    );
    const donation = txRes.rows[0];

    await tx.query(
      `INSERT INTO receipts (church_id, receipt_number, receipt_type, reference_id, issued_to, amount, payment_method, issued_date, issued_by)
       VALUES ($1, $2, 'donation', $3, $4, $5, $6, $7::date, $8)`,
      [churchId, ref, donation.id, d.is_anonymous ? 'Anonymous Donor' : d.donor_name || 'Donor', d.amount, d.payment_method, d.transaction_date, userId]
    );

    await tx.query(
      'UPDATE financial_accounts SET current_balance = current_balance + $1, updated_at = NOW() WHERE id = $2 AND church_id = $3',
      [d.amount, d.financial_account_id, churchId]
    );

    return donation;
  });

  res.status(201).json({ donation: created });
});

router.get('/income-register', requirePermission('income.view'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const result = await query(
    `SELECT it.*, ic.name AS category_name, f.name AS fund_name, fa.name AS account_name,
            u.full_name AS entered_by_name
     FROM income_transactions it
     JOIN income_categories ic ON ic.id = it.income_category_id
     JOIN funds f ON f.id = it.fund_id
     JOIN financial_accounts fa ON fa.id = it.financial_account_id
     JOIN users u ON u.id = it.entered_by
     WHERE it.church_id = $1
     ORDER BY it.transaction_date DESC, it.created_at DESC`,
    [churchId]
  );
  res.json({ income: result.rows });
});

export default router;
