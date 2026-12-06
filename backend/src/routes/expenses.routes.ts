import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

const createExpenseSchema = z.object({
  expense_date: z.string(),
  expense_category_id: z.string().uuid(),
  description: z.string().min(2),
  vendor_or_recipient: z.string().min(2).max(255),
  amount: z.number().positive(),
  payment_method: z.string().optional().nullable(),
  financial_account_id: z.string().uuid().optional().nullable(),
  fund_id: z.string().uuid(),
  invoice_number: z.string().optional().nullable(),
  submit_immediately: z.boolean().default(true),
});

router.get('/', requirePermission('expenses.create'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const status = String(req.query.status || 'all');

  const params: unknown[] = [churchId];
  let where = 'WHERE e.church_id = $1';
  if (status !== 'all') {
    params.push(status);
    where += ` AND e.status = $${params.length}`;
  }

  const result = await query(
    `SELECT e.*, ec.name AS category_name, f.name AS fund_name, fa.name AS account_name,
            u.full_name AS entered_by_name
     FROM expenses e
     JOIN expense_categories ec ON ec.id = e.expense_category_id
     JOIN funds f ON f.id = e.fund_id
     LEFT JOIN financial_accounts fa ON fa.id = e.financial_account_id
     JOIN users u ON u.id = e.entered_by
     ${where}
     ORDER BY e.expense_date DESC, e.created_at DESC`,
    params
  );

  res.json({ expenses: result.rows });
});

router.post('/', requirePermission('expenses.create'), async (req: Request, res: Response): Promise<void> => {
  const parsed = createExpenseSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const churchId = req.user!.churchId;
  const userId = req.user!.userId;

  const created = await withTransaction(async (tx) => {
    const year = new Date(d.expense_date).getFullYear();
    const countRes = await tx.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM expenses WHERE church_id = $1',
      [churchId]
    );
    const nextNum = Number(countRes.rows[0]?.count || '0') + 1;
    const code = `EXP-${year}-${String(nextNum).padStart(4, '0')}`;
    const initialStatus = d.submit_immediately ? 'pending_approval' : 'draft';

    const expRes = await tx.query<{ id: string }>(
      `INSERT INTO expenses (
        church_id, expense_code, expense_date, expense_category_id, description,
        vendor_or_recipient, amount, payment_method, financial_account_id, fund_id,
        invoice_number, status, entered_by
      ) VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING *`,
      [
        churchId,
        code,
        d.expense_date,
        d.expense_category_id,
        d.description,
        d.vendor_or_recipient,
        d.amount,
        d.payment_method ?? null,
        d.financial_account_id ?? null,
        d.fund_id,
        d.invoice_number ?? null,
        initialStatus,
        userId,
      ]
    );

    if (d.submit_immediately) {
      await tx.query(
        `INSERT INTO expense_approvals (church_id, expense_id, action, acted_by, comments)
         VALUES ($1, $2, 'submitted', $3, 'Submitted for approval')`,
        [churchId, expRes.rows[0].id, userId]
      );
    }

    return expRes.rows[0];
  });

  res.status(201).json({ expense: created });
});

router.post('/:id/approve', requirePermission('expenses.approve'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const userId = req.user!.userId;
  const expenseId = req.params.id;
  const comments = req.body.comments ? String(req.body.comments) : null;

  await withTransaction(async (tx) => {
    const expRes = await tx.query<{ id: string; status: string }>(
      'SELECT id, status FROM expenses WHERE id = $1 AND church_id = $2',
      [expenseId, churchId]
    );
    if (expRes.rows.length === 0) throw new Error('Expense not found');
    if (expRes.rows[0].status !== 'pending_approval') {
      throw new Error('Only pending expenses can be approved');
    }

    await tx.query(
      "UPDATE expenses SET status = 'approved', approved_by = $1, updated_at = NOW() WHERE id = $2",
      [userId, expenseId]
    );
    await tx.query(
      `INSERT INTO expense_approvals (church_id, expense_id, action, acted_by, comments)
       VALUES ($1, $2, 'approved', $3, $4)`,
      [churchId, expenseId, userId, comments]
    );
  });

  res.json({ message: 'Expense approved' });
});

router.post('/:id/reject', requirePermission('expenses.approve'), async (req: Request, res: Response): Promise<void> => {
  const reason = String(req.body.reason || '').trim();
  if (!reason) {
    res.status(400).json({ error: 'Rejection reason is required' });
    return;
  }

  const churchId = req.user!.churchId;
  const userId = req.user!.userId;
  const expenseId = req.params.id;

  await withTransaction(async (tx) => {
    await tx.query(
      "UPDATE expenses SET status = 'rejected', rejection_reason = $1, updated_at = NOW() WHERE id = $2 AND church_id = $3",
      [reason, expenseId, churchId]
    );
    await tx.query(
      `INSERT INTO expense_approvals (church_id, expense_id, action, acted_by, comments)
       VALUES ($1, $2, 'rejected', $3, $4)`,
      [churchId, expenseId, userId, reason]
    );
  });

  res.json({ message: 'Expense rejected' });
});

router.post('/:id/pay', requirePermission('expenses.pay'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const userId = req.user!.userId;
  const expenseId = req.params.id;
  const financialAccountId = String(req.body.financial_account_id || '');
  const paymentMethod = String(req.body.payment_method || 'Bank Transfer');

  await withTransaction(async (tx) => {
    const expRes = await tx.query<{ id: string; status: string; amount: string; financial_account_id: string | null; expense_code: string }>(
      'SELECT id, status, amount, financial_account_id, expense_code FROM expenses WHERE id = $1 AND church_id = $2',
      [expenseId, churchId]
    );
    if (expRes.rows.length === 0) throw new Error('Expense not found');
    const exp = expRes.rows[0];
    if (exp.status !== 'approved') throw new Error('Only approved expenses can be marked as paid');

    const accountId = financialAccountId || exp.financial_account_id;
    if (!accountId) throw new Error('Financial account is required for payment');

    await tx.query(
      `UPDATE expenses
       SET status = 'paid', financial_account_id = $1, payment_method = $2, paid_by = $3, paid_at = NOW(), updated_at = NOW()
       WHERE id = $4`,
      [accountId, paymentMethod, userId, expenseId]
    );

    await tx.query(
      'UPDATE financial_accounts SET current_balance = current_balance - $1, updated_at = NOW() WHERE id = $2 AND church_id = $3',
      [Number(exp.amount), accountId, churchId]
    );

    await tx.query(
      `INSERT INTO expense_approvals (church_id, expense_id, action, acted_by, comments)
       VALUES ($1, $2, 'paid', $3, $4)`,
      [churchId, expenseId, userId, `Paid via ${paymentMethod}`]
    );

    await tx.query(
      `INSERT INTO audit_logs (church_id, user_id, action, entity_type, entity_id, new_values)
       VALUES ($1, $2, 'EXPENSE_PAID', 'expenses', $3, $4::jsonb)`,
      [churchId, userId, expenseId, JSON.stringify({ expense_code: exp.expense_code, amount: exp.amount })]
    );
  });

  res.json({ message: 'Expense marked as paid' });
});

export default router;
