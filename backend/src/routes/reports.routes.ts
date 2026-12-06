import { Router, Request, Response } from 'express';
import { query } from '../db/index.js';
import { authenticate, requirePermission } from '../middleware/auth.js';

const router = Router();
router.use(authenticate);

router.get('/summary', requirePermission('dashboard.view'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;

  const [incomeRes, expenseRes, accountRes, titheRes, offeringRes, donationRes] = await Promise.all([
    query<{ total: string }>(
      "SELECT COALESCE(SUM(amount), 0)::text AS total FROM income_transactions WHERE church_id = $1 AND status = 'posted'",
      [churchId]
    ),
    query<{ total: string }>(
      "SELECT COALESCE(SUM(amount), 0)::text AS total FROM expenses WHERE church_id = $1 AND status = 'paid'",
      [churchId]
    ),
    query<{ account_type: string; total: string }>(
      'SELECT account_type, COALESCE(SUM(current_balance), 0)::text AS total FROM financial_accounts WHERE church_id = $1 GROUP BY account_type',
      [churchId]
    ),
    query<{ total: string }>(
      "SELECT COALESCE(SUM(amount), 0)::text AS total FROM income_transactions WHERE church_id = $1 AND source_type = 'tithe' AND status = 'posted'",
      [churchId]
    ),
    query<{ total: string }>(
      "SELECT COALESCE(SUM(amount), 0)::text AS total FROM income_transactions WHERE church_id = $1 AND source_type = 'offering' AND status = 'posted'",
      [churchId]
    ),
    query<{ total: string }>(
      "SELECT COALESCE(SUM(amount), 0)::text AS total FROM income_transactions WHERE church_id = $1 AND source_type = 'donation' AND status = 'posted'",
      [churchId]
    ),
  ]);

  const totalIncome = Number(incomeRes.rows[0]?.total || 0);
  const totalExpenses = Number(expenseRes.rows[0]?.total || 0);
  const cashBalance = Number(accountRes.rows.find((a) => a.account_type === 'cash')?.total || 0);
  const bankBalance = Number(accountRes.rows.find((a) => a.account_type === 'bank')?.total || 0);

  res.json({
    totalIncome: totalIncome.toFixed(2),
    totalExpenses: totalExpenses.toFixed(2),
    netSurplus: (totalIncome - totalExpenses).toFixed(2),
    cashBalance: cashBalance.toFixed(2),
    bankBalance: bankBalance.toFixed(2),
    monthlyTithe: Number(titheRes.rows[0]?.total || 0).toFixed(2),
    sundayOffering: Number(offeringRes.rows[0]?.total || 0).toFixed(2),
    otherDonations: Number(donationRes.rows[0]?.total || 0).toFixed(2),
  });
});

router.get('/audit-logs', requirePermission('audit.view'), async (req: Request, res: Response): Promise<void> => {
  const churchId = req.user!.churchId;
  const result = await query(
    `SELECT al.*, u.full_name AS user_name, u.email AS user_email
     FROM audit_logs al
     LEFT JOIN users u ON u.id = al.user_id
     WHERE al.church_id = $1
     ORDER BY al.created_at DESC
     LIMIT 200`,
    [churchId]
  );
  res.json({ logs: result.rows });
});

export default router;
