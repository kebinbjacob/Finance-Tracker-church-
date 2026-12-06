import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

async function ensureTithePeriods(churchId: string, year: number) {
  const existing = await query<{ id: string; year: number; month: number; label: string; is_locked: boolean }>(
    'SELECT id, year, month, label, is_locked FROM tithe_periods WHERE church_id = $1 AND year = $2 ORDER BY month ASC',
    [churchId, year]
  );
  if (existing.rows.length === 12) return existing.rows;

  return withTransaction(async (tx) => {
    let fpRes = await tx.query<{ id: string }>(
      'SELECT id FROM financial_periods WHERE church_id = $1 AND name = $2 LIMIT 1',
      [churchId, `FY ${year}`]
    );
    if (fpRes.rows.length === 0) {
      fpRes = await tx.query<{ id: string }>(
        `INSERT INTO financial_periods (church_id, name, start_date, end_date)
         VALUES ($1, $2, $3::date, $4::date) RETURNING id`,
        [churchId, `FY ${year}`, `${year}-01-01`, `${year}-12-31`]
      );
    }
    const fpId = fpRes.rows[0].id;

    for (let m = 1; m <= 12; m++) {
      await tx.query(
        `INSERT INTO tithe_periods (church_id, financial_period_id, year, month, label)
         VALUES ($1, $2, $3, $4, $5)
         ON CONFLICT (church_id, year, month) DO NOTHING`,
        [churchId, fpId, year, m, `${MONTH_NAMES[m - 1]} ${year}`]
      );
    }

    const res = await tx.query<{ id: string; year: number; month: number; label: string; is_locked: boolean }>(
      'SELECT id, year, month, label, is_locked FROM tithe_periods WHERE church_id = $1 AND year = $2 ORDER BY month ASC',
      [churchId, year]
    );
    return res.rows;
  });
}

router.get('/periods', requirePermission('tithe.manage'), async (req: Request, res: Response): Promise<void> => {
  const year = Number(req.query.year) || new Date().getFullYear();
  const periods = await ensureTithePeriods(req.user!.churchId, year);
  res.json({ year, periods });
});

router.get('/dashboard', requirePermission('tithe.manage'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const year = Number(req.query.year) || new Date().getFullYear();
  const month = Number(req.query.month) || new Date().getMonth() + 1;

  await ensureTithePeriods(churchId, year);

  const [famRes, periodRes] = await Promise.all([
    query<{ count: string }>("SELECT COUNT(*)::text AS count FROM families WHERE church_id = $1 AND status = 'active'", [churchId]),
    query<{ id: string }>('SELECT id FROM tithe_periods WHERE church_id = $1 AND year = $2 AND month = $3', [churchId, year, month]),
  ]);

  const totalFamilies = Number(famRes.rows[0]?.count || '0');
  const periodId = periodRes.rows[0]?.id;

  let totalCollectedThisMonth = 0;
  let familiesWithPayments = 0;
  let partialPayments = 0;

  if (periodId) {
    const allocRes = await query<{ family_id: string; total_alloc: string; has_partial: boolean }>(
      `SELECT ta.family_id,
              SUM(ta.allocated_amount)::text AS total_alloc,
              BOOL_OR(ta.allocation_status = 'partial') AS has_partial
       FROM tithe_allocations ta
       JOIN tithe_payments tp ON tp.id = ta.tithe_payment_id
       WHERE ta.church_id = $1 AND ta.tithe_period_id = $2 AND tp.status = 'posted'
       GROUP BY ta.family_id`,
      [churchId, periodId]
    );

    familiesWithPayments = allocRes.rows.length;
    for (const r of allocRes.rows) {
      totalCollectedThisMonth += Number(r.total_alloc);
      if (r.has_partial) partialPayments++;
    }
  }

  res.json({
    year,
    month,
    totalCollectedThisMonth: totalCollectedThisMonth.toFixed(2),
    totalFamilies,
    familiesWithPayments,
    familiesWithoutPayments: Math.max(0, totalFamilies - familiesWithPayments),
    partialPayments,
  });
});

router.get('/register', requirePermission('tithe.manage'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const year = Number(req.query.year) || new Date().getFullYear();
  const periods = await ensureTithePeriods(churchId, year);

  const familiesRes = await query<{ id: string; family_code: string; family_name: string; head_name: string }>(
    "SELECT id, family_code, family_name, head_name FROM families WHERE church_id = $1 AND status = 'active' ORDER BY family_code ASC",
    [churchId]
  );

  const allocRes = await query<{
    family_id: string;
    tithe_period_id: string;
    total_amount: string;
    statuses: string[];
  }>(
    `SELECT ta.family_id, ta.tithe_period_id,
            SUM(ta.allocated_amount)::text AS total_amount,
            ARRAY_AGG(ta.allocation_status) AS statuses
     FROM tithe_allocations ta
     JOIN tithe_payments tp ON tp.id = ta.tithe_payment_id
     JOIN tithe_periods tper ON tper.id = ta.tithe_period_id
     WHERE ta.church_id = $1 AND tper.year = $2 AND tp.status = 'posted'
     GROUP BY ta.family_id, ta.tithe_period_id`,
    [churchId, year]
  );

  const allocMap = new Map<string, { amount: string; status: string }>();
  for (const row of allocRes.rows) {
    const status = row.statuses.includes('paid')
      ? 'paid'
      : row.statuses.includes('partial')
      ? 'partial'
      : row.statuses.includes('exempt')
      ? 'exempt'
      : 'pending';
    allocMap.set(`${row.family_id}:${row.tithe_period_id}`, {
      amount: Number(row.total_amount).toFixed(2),
      status,
    });
  }

  const rows = familiesRes.rows.map((fam) => ({
    ...fam,
    months: periods.map((p) => {
      const cell = allocMap.get(`${fam.id}:${p.id}`);
      return {
        tithe_period_id: p.id,
        month: p.month,
        status: cell?.status || 'pending',
        amount: cell?.amount || '0.00',
      };
    }),
  }));

  res.json({ year, periods, rows });
});

const createPaymentSchema = z.object({
  family_id: z.string().uuid(),
  payment_date: z.string(),
  total_amount: z.number().positive(),
  payment_method: z.string().min(1),
  reference_number: z.string().optional().nullable(),
  financial_account_id: z.string().uuid(),
  fund_id: z.string().uuid(),
  remarks: z.string().optional().nullable(),
  allocations: z
    .array(
      z.object({
        tithe_period_id: z.string().uuid(),
        allocated_amount: z.number().positive(),
        allocation_status: z.enum(['paid', 'partial', 'exempt']).default('paid'),
      })
    )
    .min(1),
});

router.post('/payments', requirePermission('tithe.manage'), async (req: Request, res: Response): Promise<void> => {
  const parsed = createPaymentSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const allocSum = d.allocations.reduce((s, a) => s + a.allocated_amount, 0);
  if (Math.abs(allocSum - d.total_amount) > 0.01) {
    res.status(400).json({ error: 'Sum of month allocations must equal total payment amount' });
    return;
  }

  const churchId = req.user!.churchId;
  const userId = req.user!.userId;

  const payment = await withTransaction(async (tx) => {
    const famRes = await tx.query<{ family_name: string }>(
      'SELECT family_name FROM families WHERE id = $1 AND church_id = $2',
      [d.family_id, churchId]
    );
    if (famRes.rows.length === 0) throw new Error('Family not found');

    const year = new Date(d.payment_date).getFullYear();
    const countRes = await tx.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM tithe_payments WHERE church_id = $1',
      [churchId]
    );
    const nextNum = Number(countRes.rows[0]?.count || '0') + 1;
    const receiptNumber = `TIT-${year}-${String(nextNum).padStart(4, '0')}`;

    const payRes = await tx.query<{ id: string }>(
      `INSERT INTO tithe_payments (
        church_id, family_id, receipt_number, payment_date, total_amount,
        payment_method, reference_number, financial_account_id, fund_id, received_by, remarks
      ) VALUES ($1, $2, $3, $4::date, $5, $6, $7, $8, $9, $10, $11)
      RETURNING *`,
      [
        churchId,
        d.family_id,
        receiptNumber,
        d.payment_date,
        d.total_amount,
        d.payment_method,
        d.reference_number ?? null,
        d.financial_account_id,
        d.fund_id,
        userId,
        d.remarks ?? null,
      ]
    );
    const createdPayment = payRes.rows[0];

    for (const alloc of d.allocations) {
      await tx.query(
        `INSERT INTO tithe_allocations (church_id, tithe_payment_id, tithe_period_id, family_id, allocated_amount, allocation_status)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [churchId, createdPayment.id, alloc.tithe_period_id, d.family_id, alloc.allocated_amount, alloc.allocation_status]
      );
    }

    await tx.query(
      `INSERT INTO receipts (church_id, receipt_number, receipt_type, reference_id, issued_to, amount, payment_method, issued_date, issued_by)
       VALUES ($1, $2, 'tithe', $3, $4, $5, $6, $7::date, $8)`,
      [churchId, receiptNumber, createdPayment.id, famRes.rows[0].family_name, d.total_amount, d.payment_method, d.payment_date, userId]
    );

    const catRes = await tx.query<{ id: string }>(
      "SELECT id FROM income_categories WHERE church_id = $1 AND name = 'Monthly Tithe' LIMIT 1",
      [churchId]
    );
    if (catRes.rows.length > 0) {
      await tx.query(
        `INSERT INTO income_transactions (
          church_id, income_reference, transaction_date, source_type, income_category_id,
          amount, payment_method, reference_number, financial_account_id, fund_id, entered_by, remarks
        ) VALUES ($1, $2, $3::date, 'tithe', $4, $5, $6, $7, $8, $9, $10, $11)`,
        [
          churchId,
          receiptNumber,
          d.payment_date,
          catRes.rows[0].id,
          d.total_amount,
          d.payment_method,
          d.reference_number ?? null,
          d.financial_account_id,
          d.fund_id,
          userId,
          `Tithe from ${famRes.rows[0].family_name}`,
        ]
      );
    }

    await tx.query(
      'UPDATE financial_accounts SET current_balance = current_balance + $1, updated_at = NOW() WHERE id = $2 AND church_id = $3',
      [d.total_amount, d.financial_account_id, churchId]
    );

    await tx.query(
      `INSERT INTO audit_logs (church_id, user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, $2, 'TITHE_PAYMENT_POSTED', 'tithe_payments', $3, $4::jsonb)`,
      [churchId, userId, createdPayment.id, JSON.stringify({ receiptNumber, total_amount: d.total_amount, family_id: d.family_id })]
    );

    return createdPayment;
  });

  res.status(201).json({ payment });
});

router.post('/payments/:id/reverse', requirePermission('tithe.reverse'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const userId = req.user!.userId;
  const paymentId = req.params.id;

  await withTransaction(async (tx) => {
    const payRes = await tx.query<{
      id: string;
      status: string;
      total_amount: string;
      financial_account_id: string;
      receipt_number: string;
    }>('SELECT id, status, total_amount, financial_account_id, receipt_number FROM tithe_payments WHERE id = $1 AND church_id = $2', [
      paymentId,
      churchId,
    ]);

    if (payRes.rows.length === 0) throw new Error('Payment not found');
    const p = payRes.rows[0];
    if (p.status === 'reversed') throw new Error('Payment is already reversed');

    await tx.query("UPDATE tithe_payments SET status = 'reversed' WHERE id = $1", [paymentId]);
    await tx.query("UPDATE income_transactions SET status = 'reversed' WHERE church_id = $1 AND income_reference = $2", [
      churchId,
      p.receipt_number,
    ]);
    await tx.query(
      'UPDATE financial_accounts SET current_balance = current_balance - $1, updated_at = NOW() WHERE id = $2 AND church_id = $3',
      [Number(p.total_amount), p.financial_account_id, churchId]
    );
    await tx.query(
      `INSERT INTO audit_logs (church_id, user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, $2, 'TITHE_PAYMENT_REVERSED', 'tithe_payments', $3, $4::jsonb)`,
      [churchId, userId, paymentId, JSON.stringify({ receipt_number: p.receipt_number })]
    );
  });

  res.json({ message: 'Tithe payment reversed successfully' });
});

export default router;
