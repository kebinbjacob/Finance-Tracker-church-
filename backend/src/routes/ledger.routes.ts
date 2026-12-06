import { Router, Request, Response } from 'express';
import { z } from 'zod';
import { query, withTransaction } from '../db/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

// ============================================================================
// FUNDS
// ============================================================================
router.get('/funds', requirePermission('funds.manage'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const result = await query(
    `SELECT f.*,
            COALESCE((SELECT SUM(it.amount) FROM income_transactions it WHERE it.fund_id = f.id AND it.status = 'posted'), 0) AS total_income,
            COALESCE((SELECT SUM(e.amount) FROM expenses e WHERE e.fund_id = f.id AND e.status = 'paid'), 0) AS total_expense
     FROM funds f
     WHERE f.church_id = $1
     ORDER BY f.code ASC`,
    [churchId]
  );

  const funds = result.rows.map((r: Record<string, unknown>) => {
    const opening = Number(r.opening_balance || 0);
    const inc = Number(r.total_income || 0);
    const exp = Number(r.total_expense || 0);
    return {
      ...r,
      current_balance: (opening + inc - exp).toFixed(2),
    };
  });

  res.json({ funds });
});

// ============================================================================
// CASH & BANK ACCOUNTS + TRANSFERS
// ============================================================================
router.get('/accounts', requirePermission('accounts.manage'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const result = await query(
    'SELECT * FROM financial_accounts WHERE church_id = $1 ORDER BY account_type, name',
    [churchId]
  );
  res.json({ accounts: result.rows });
});

const transferSchema = z.object({
  from_account_id: z.string().uuid(),
  to_account_id: z.string().uuid(),
  amount: z.number().positive(),
  transfer_date: z.string(),
  remarks: z.string().optional().nullable(),
});

router.post('/accounts/transfer', requirePermission('accounts.manage'), async (req: Request, res: Response): Promise<void> => {
  const parsed = transferSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  if (d.from_account_id === d.to_account_id) {
    res.status(400).json({ error: 'Source and destination accounts must be different' });
    return;
  }

  const churchId = req.user!.churchId;
  const userId = req.user!.userId;

  await withTransaction(async (tx) => {
    await tx.query(
      'UPDATE financial_accounts SET current_balance = current_balance - $1, updated_at = NOW() WHERE id = $2 AND church_id = $3',
      [d.amount, d.from_account_id, churchId]
    );
    await tx.query(
      'UPDATE financial_accounts SET current_balance = current_balance + $1, updated_at = NOW() WHERE id = $2 AND church_id = $3',
      [d.amount, d.to_account_id, churchId]
    );
    await tx.query(
      `INSERT INTO audit_logs (church_id, user_id, action, entity_type, new_values)
       VALUES ($1, $2, 'ACCOUNT_TRANSFER', 'financial_accounts', $3::jsonb)`,
      [churchId, userId, JSON.stringify(d)]
    );
  });

  res.json({ message: 'Account transfer completed' });
});

// ============================================================================
// DOUBLE-ENTRY ACCOUNTING LEDGER
// ============================================================================
router.get('/chart-of-accounts', requirePermission('ledger.manage'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const result = await query('SELECT * FROM chart_of_accounts WHERE church_id = $1 ORDER BY code ASC', [churchId]);
  res.json({ accounts: result.rows });
});

router.get('/journal-entries', requirePermission('ledger.manage'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const result = await query(
    `SELECT je.*, u.full_name AS created_by_name,
            COALESCE((SELECT SUM(jl.debit) FROM journal_lines jl WHERE jl.journal_entry_id = je.id), 0) AS total_debit,
            COALESCE((SELECT SUM(jl.credit) FROM journal_lines jl WHERE jl.journal_entry_id = je.id), 0) AS total_credit
     FROM journal_entries je
     JOIN users u ON u.id = je.created_by
     WHERE je.church_id = $1
     ORDER BY je.entry_date DESC, je.created_at DESC`,
    [churchId]
  );
  res.json({ entries: result.rows });
});

const journalEntrySchema = z.object({
  entry_date: z.string(),
  description: z.string().min(2),
  lines: z
    .array(
      z.object({
        account_id: z.string().uuid(),
        fund_id: z.string().uuid().optional().nullable(),
        debit: z.number().min(0).default(0),
        credit: z.number().min(0).default(0),
        description: z.string().optional().nullable(),
      })
    )
    .min(2),
});

router.post('/journal-entries', requirePermission('ledger.manage'), async (req: Request, res: Response): Promise<void> => {
  const parsed = journalEntrySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Validation failed', details: parsed.error.flatten() });
    return;
  }

  const d = parsed.data;
  const totalDebit = d.lines.reduce((s, l) => s + l.debit, 0);
  const totalCredit = d.lines.reduce((s, l) => s + l.credit, 0);

  if (Math.abs(totalDebit - totalCredit) > 0.01 || totalDebit <= 0) {
    res.status(400).json({ error: 'Journal entry must be balanced (total debits must equal total credits)' });
    return;
  }

  const churchId = req.user!.churchId;
  const userId = req.user!.userId;

  const entry = await withTransaction(async (tx) => {
    const year = new Date(d.entry_date).getFullYear();
    const countRes = await tx.query<{ count: string }>(
      'SELECT COUNT(*)::text AS count FROM journal_entries WHERE church_id = $1',
      [churchId]
    );
    const nextNum = Number(countRes.rows[0]?.count || '0') + 1;
    const entryNumber = `JE-${year}-${String(nextNum).padStart(4, '0')}`;

    const jeRes = await tx.query<{ id: string }>(
      `INSERT INTO journal_entries (church_id, entry_number, entry_date, description, status, created_by)
       VALUES ($1, $2, $3::date, $4, 'posted', $5) RETURNING *`,
      [churchId, entryNumber, d.entry_date, d.description, userId]
    );
    const je = jeRes.rows[0];

    for (const line of d.lines) {
      await tx.query(
        `INSERT INTO journal_lines (journal_entry_id, church_id, account_id, fund_id, debit, credit, description)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [je.id, churchId, line.account_id, line.fund_id ?? null, line.debit, line.credit, line.description ?? null]
      );
    }

    return je;
  });

  res.status(201).json({ entry });
});

router.get('/trial-balance', requirePermission('ledger.manage'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const result = await query(
    `SELECT coa.code, coa.name, coa.account_type,
            COALESCE(SUM(jl.debit), 0)::text AS total_debit,
            COALESCE(SUM(jl.credit), 0)::text AS total_credit
     FROM chart_of_accounts coa
     LEFT JOIN journal_lines jl ON jl.account_id = coa.id
     LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id AND je.status = 'posted'
     WHERE coa.church_id = $1
     GROUP BY coa.id, coa.code, coa.name, coa.account_type
     ORDER BY coa.code ASC`,
    [churchId]
  );
  res.json({ trialBalance: result.rows });
});

export default router;
