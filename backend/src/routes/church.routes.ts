import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query } from '../db/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const updateChurchSchema = z.object({
  name: z.string().min(2).max(255),
  address: z.string().optional().nullable(),
  phone: z.string().optional().nullable(),
  email: z.string().email().optional().nullable().or(z.literal('')),
  registration_details: z.string().optional().nullable(),
  currency: z.string().min(3).max(10),
  financial_year_start_month: z.number().int().min(1).max(12),
  timezone: z.string().min(1).max(100),
  receipt_prefix: z.string().min(2).max(20),
  receipt_footer: z.string().optional().nullable(),
  bank_account_info: z.record(z.unknown()).optional(),
  signature_details: z.record(z.unknown()).optional(),
});

router.get('/', async (req: Request, res: Response): Promise<void> => {
  const result = await query('SELECT * FROM churches WHERE id = $1', [req.user!.churchId]);
  if (result.rows.length === 0) {
    res.status(404).json({ error: 'Church not found' });
    return;
  }
  res.json({ church: result.rows[0] });
});

router.put('/', requirePermission('church.configure'), async (req: Request, res: Response): Promise<void> => {
  const parsed = updateChurchSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const result = await query(
    `UPDATE churches
     SET name = $1, address = $2, phone = $3, email = $4, registration_details = $5,
         currency = $6, financial_year_start_month = $7, timezone = $8,
         receipt_prefix = $9, receipt_footer = $10,
         bank_account_info = COALESCE($11::jsonb, bank_account_info),
         signature_details = COALESCE($12::jsonb, signature_details),
         updated_at = NOW()
     WHERE id = $13
     RETURNING *`,
    [
      d.name,
      d.address ?? null,
      d.phone ?? null,
      d.email || null,
      d.registration_details ?? null,
      d.currency,
      d.financial_year_start_month,
      d.timezone,
      d.receipt_prefix,
      d.receipt_footer ?? null,
      d.bank_account_info ? JSON.stringify(d.bank_account_info) : null,
      d.signature_details ? JSON.stringify(d.signature_details) : null,
      req.user!.churchId,
    ]
  );

  res.json({ church: result.rows[0] });
});

router.get('/categories', async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const [incomeCategories, expenseCategories, funds, accounts] = await Promise.all([
    query('SELECT * FROM income_categories WHERE church_id = $1 ORDER BY name', [churchId]),
    query('SELECT * FROM expense_categories WHERE church_id = $1 ORDER BY name', [churchId]),
    query('SELECT * FROM funds WHERE church_id = $1 ORDER BY name', [churchId]),
    query('SELECT * FROM financial_accounts WHERE church_id = $1 ORDER BY name', [churchId]),
  ]);

  res.json({
    incomeCategories: incomeCategories.rows,
    expenseCategories: expenseCategories.rows,
    funds: funds.rows,
    accounts: accounts.rows,
  });
});

export default router;
