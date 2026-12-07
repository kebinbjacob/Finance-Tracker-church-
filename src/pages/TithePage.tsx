import React, { useEffect, useState } from 'react';
import {
  CalendarCheck,
  Plus,
  Users,
  CheckCircle2,
  Clock,
  AlertCircle,
  X,
  Download,
  Printer,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { printChurchReceipt } from '../lib/printReceipt';

interface TithePeriod {
  id: string;
  year: number;
  month: number;
  label: string;
}

interface RegisterRow {
  id: string;
  family_code: string;
  family_name: string;
  head_name: string;
  months: Array<{
    tithe_period_id: string;
    month: number;
    status: 'paid' | 'partial' | 'pending' | 'exempt';
    amount: string;
  }>;
}

interface DashboardStats {
  totalCollectedThisMonth: string;
  totalFamilies: number;
  familiesWithPayments: number;
  familiesWithoutPayments: number;
  partialPayments: number;
}

interface Account {
  id: string;
  name: string;
}

interface Fund {
  id: string;
  name: string;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function TithePage() {
  const [year, setYear] = useState(2026);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [periods, setPeriods] = useState<TithePeriod[]>([]);
  const [rows, setRows] = useState<RegisterRow[]>([]);
  const [payments, setPayments] = useState<Array<{
    id: string;
    receipt_number: string;
    payment_date: string;
    total_amount: string;
    payment_method: string;
    families?: { family_name?: string; family_code?: string };
  }>>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [funds, setFunds] = useState<Fund[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [showPayModal, setShowPayModal] = useState(false);
  const [payForm, setPayForm] = useState({
    family_id: '',
    payment_date: new Date().toISOString().slice(0, 10),
    payment_method: 'Cash',
    reference_number: '',
    financial_account_id: '',
    fund_id: '',
    remarks: '',
    tithe_period_id: '',
    allocated_amount: '',
    allocation_status: 'paid' as 'paid' | 'partial',
    send_email: true,
  });
  const [submitting, setSubmitting] = useState(false);

  async function loadData() {
    setLoading(true);
    setError('');
    try {
      const [dashRes, regRes, catRes, payRes] = await Promise.all([
        apiFetch<DashboardStats>(`/tithe/dashboard?year=${year}&month=${new Date().getMonth() + 1}`),
        apiFetch<{ periods: TithePeriod[]; rows: RegisterRow[] }>(`/tithe/register?year=${year}`),
        apiFetch<{ accounts: Account[]; funds: Fund[] }>('/church/categories'),
        apiFetch<{ payments: typeof payments }>('/tithe/payments'),
      ]);
      setStats(dashRes);
      setPeriods(regRes.periods);
      setRows(regRes.rows);
      setPayments(payRes.payments || []);
      setAccounts(catRes.accounts);
      setFunds(catRes.funds);

      if (regRes.rows.length > 0 && !payForm.family_id) {
        setPayForm((f) => ({ ...f, family_id: regRes.rows[0].id }));
      }
      if (regRes.periods.length > 0 && !payForm.tithe_period_id) {
        setPayForm((f) => ({ ...f, tithe_period_id: regRes.periods[0].id }));
      }
      if (catRes.accounts.length > 0 && !payForm.financial_account_id) {
        setPayForm((f) => ({ ...f, financial_account_id: catRes.accounts[0].id }));
      }
      if (catRes.funds.length > 0 && !payForm.fund_id) {
        setPayForm((f) => ({ ...f, fund_id: catRes.funds[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tithe data');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, [year]);

  async function handleRecordPayment(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      const amount = Number(payForm.allocated_amount);
      await apiFetch('/tithe/payments', {
        method: 'POST',
        body: JSON.stringify({
          family_id: payForm.family_id,
          payment_date: payForm.payment_date,
          total_amount: amount,
          payment_method: payForm.payment_method,
          reference_number: payForm.reference_number || null,
          financial_account_id: payForm.financial_account_id,
          fund_id: payForm.fund_id,
          remarks: payForm.remarks || null,
          send_email: payForm.send_email,
          allocations: [
            {
              tithe_period_id: payForm.tithe_period_id,
              allocated_amount: amount,
              allocation_status: payForm.allocation_status,
            },
          ],
        }),
      });
      setShowPayModal(false);
      setPayForm((f) => ({ ...f, allocated_amount: '', reference_number: '', remarks: '' }));
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment');
    } finally {
      setSubmitting(false);
    }
  }

  const badgeStyle = (status: string) => {
    switch (status) {
      case 'paid':
        return 'bg-emerald-50 text-emerald-700 border-emerald-200';
      case 'partial':
        return 'bg-amber-50 text-amber-700 border-amber-200';
      case 'exempt':
        return 'bg-blue-50 text-blue-700 border-blue-200';
      default:
        return 'bg-slate-50 text-slate-400 border-slate-200';
    }
  };

  async function handleDeletePayment(id: string) {
    if (!window.confirm('Delete this tithe payment?')) return;
    try {
      await apiFetch(`/tithe/payments/${id}`, { method: 'DELETE' });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  function exportTitheExcel() {
    const header = ['Family Code', 'Family Name', 'Family Head', ...MONTHS];
    const lines = rows.map((r) => [
      r.family_code,
      `"${r.family_name.replace(/"/g, '""')}"`,
      `"${r.head_name.replace(/"/g, '""')}"`,
      ...r.months.map((m) => (m.status === 'pending' ? 'Pending' : `${m.status} (${m.amount})`)),
    ].join(','));
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `monthly-tithe-register-${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Monthly Tithe Management</h2>
          <p className="text-sm text-slate-500">Track family-wise monthly tithes, partial payments, and receipts.</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value={2025}>FY 2025</option>
            <option value={2026}>FY 2026</option>
            <option value={2027}>FY 2027</option>
          </select>
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg"
          >
            <Printer className="h-4 w-4" />
            PDF / Print
          </button>
          <button
            onClick={exportTitheExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg"
          >
            <Download className="h-4 w-4" />
            Excel
          </button>
          <button
            onClick={() => setShowPayModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-medium rounded-lg"
          >
            <Plus className="h-4 w-4" />
            Record Tithe Payment
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Tithe Dashboard Cards */}
      {stats && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500 uppercase">Collected This Month</p>
            <p className="text-xl font-bold text-emerald-700 mt-1">{stats.totalCollectedThisMonth}</p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500 uppercase">Total Families</p>
            <p className="text-xl font-bold text-slate-900 mt-1 flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-600" />
              {stats.totalFamilies}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500 uppercase">With Payments</p>
            <p className="text-xl font-bold text-emerald-700 mt-1 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4" />
              {stats.familiesWithPayments}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500 uppercase">No Recorded Payment</p>
            <p className="text-xl font-bold text-slate-600 mt-1 flex items-center gap-2">
              <Clock className="h-4 w-4" />
              {stats.familiesWithoutPayments}
            </p>
          </div>
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <p className="text-xs font-medium text-slate-500 uppercase">Partial Payments</p>
            <p className="text-xl font-bold text-amber-600 mt-1 flex items-center gap-2">
              <CalendarCheck className="h-4 w-4" />
              {stats.partialPayments}
            </p>
          </div>
        </div>
      )}

      {/* Monthly Tithe Register */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-800">Monthly Tithe Register — {year}</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/60 text-slate-600">
                <th className="py-2.5 px-3 font-semibold sticky left-0 bg-slate-50">Family</th>
                {MONTHS.map((m) => (
                  <th key={m} className="py-2.5 px-2 font-semibold text-center">
                    {m}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={13} className="py-8 text-center text-slate-500">
                    Loading register...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={13} className="py-8 text-center text-slate-500">
                    No active families registered.
                  </td>
                </tr>
              ) : (
                rows.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-3 font-medium text-slate-900 sticky left-0 bg-white whitespace-nowrap">
                      <div className="text-xs font-mono text-indigo-700">{row.family_code}</div>
                      <div>{row.family_name}</div>
                      <div className="text-[11px] text-slate-500 font-normal">{row.head_name}</div>
                    </td>
                    {row.months.map((cell) => (
                      <td key={cell.tithe_period_id} className="py-2 px-1.5 text-center">
                        <span
                          className={`inline-block px-2 py-1 rounded border text-[11px] font-medium capitalize ${badgeStyle(
                            cell.status
                          )}`}
                          title={`Amount: ${cell.amount}`}
                        >
                          {cell.status === 'pending' ? '—' : `${cell.status} (${cell.amount})`}
                        </span>
                      </td>
                    ))}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Recent Tithe Payments */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h3 className="text-sm font-semibold text-slate-800">Recorded Tithe Payments</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <th className="py-3 px-4">Receipt #</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Family</th>
                <th className="py-3 px-4">Method</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {payments.length === 0 ? (
                <tr><td colSpan={6} className="py-6 text-center text-slate-500">No tithe payments recorded yet.</td></tr>
              ) : (
                payments.map((p) => (
                  <tr key={p.id} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-mono text-xs font-semibold text-indigo-700">{p.receipt_number}</td>
                    <td className="py-2.5 px-4">{p.payment_date.slice(0, 10)}</td>
                    <td className="py-2.5 px-4 font-medium text-slate-900">{p.families?.family_name || '—'}</td>
                    <td className="py-2.5 px-4 text-slate-600">{p.payment_method}</td>
                    <td className="py-2.5 px-4 font-semibold text-emerald-700">{p.total_amount}</td>
                    <td className="py-2.5 px-4 text-right space-x-1">
                      <button
                        onClick={() =>
                          printChurchReceipt({
                            receiptNumber: p.receipt_number,
                            date: p.payment_date.slice(0, 10),
                            familyName: p.families?.family_name || 'Family',
                            amount: Number(p.total_amount).toFixed(2),
                            paymentMethod: p.payment_method,
                          })
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium bg-indigo-50 text-indigo-700 hover:bg-indigo-100 rounded"
                      >
                        <Printer className="h-3 w-3" /> PDF
                      </button>
                      <button
                        onClick={() => handleDeletePayment(p.id)}
                        className="inline-flex items-center p-1 text-red-600 hover:bg-red-50 rounded"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Record Payment Modal */}
      {showPayModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Record Tithe Payment</h3>
              <button onClick={() => setShowPayModal(false)} className="p-1 text-slate-400 hover:text-slate-600">
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleRecordPayment} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Family *</label>
                <select
                  required
                  value={payForm.family_id}
                  onChange={(e) => setPayForm({ ...payForm, family_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                >
                  {rows.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.family_code} — {r.family_name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Month Allocation *</label>
                  <select
                    required
                    value={payForm.tithe_period_id}
                    onChange={(e) => setPayForm({ ...payForm, tithe_period_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    {periods.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amount *</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={payForm.allocated_amount}
                    onChange={(e) => setPayForm({ ...payForm, allocated_amount: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Payment Date *</label>
                  <input
                    type="date"
                    required
                    value={payForm.payment_date}
                    onChange={(e) => setPayForm({ ...payForm, payment_date: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Allocation Status</label>
                  <select
                    value={payForm.allocation_status}
                    onChange={(e) => setPayForm({ ...payForm, allocation_status: e.target.value as 'paid' | 'partial' })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="paid">Paid</option>
                    <option value="partial">Partial</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Payment Method</label>
                  <select
                    value={payForm.payment_method}
                    onChange={(e) => setPayForm({ ...payForm, payment_method: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                    <option value="UPI / Online">UPI / Online</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Account *</label>
                  <select
                    required
                    value={payForm.financial_account_id}
                    onChange={(e) => setPayForm({ ...payForm, financial_account_id: e.target.value })}
                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                  >
                    {accounts.map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Fund *</label>
                <select
                  required
                  value={payForm.fund_id}
                  onChange={(e) => setPayForm({ ...payForm, fund_id: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                >
                  {funds.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Remarks</label>
                <input
                  value={payForm.remarks}
                  onChange={(e) => setPayForm({ ...payForm, remarks: e.target.value })}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
                />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700 pt-1">
                <input
                  type="checkbox"
                  checked={payForm.send_email}
                  onChange={(e) => setPayForm({ ...payForm, send_email: e.target.checked })}
                />
                Email receipt to family (if email is on file)
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowPayModal(false)}
                  className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm font-medium bg-indigo-900 hover:bg-indigo-800 text-white rounded-lg disabled:opacity-50"
                >
                  {submitting ? 'Recording...' : 'Record Payment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
