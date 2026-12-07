import React, { useEffect, useState } from 'react';
import { Plus, CheckCircle2, XCircle, Banknote, AlertCircle, X, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface Expense {
  id: string;
  expense_code: string;
  expense_date: string;
  category_name: string;
  description: string;
  vendor_or_recipient: string;
  amount: string;
  fund_name: string;
  account_name: string | null;
  status: string;
  rejection_reason: string | null;
}

export function ExpensesPage({ defaultFilter = 'all' }: { defaultFilter?: string }) {
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [statusFilter, setStatusFilter] = useState(defaultFilter);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [funds, setFunds] = useState<Array<{ id: string; name: string }>>([]);
  const [accounts, setAccounts] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({
    expense_date: new Date().toISOString().slice(0, 10),
    expense_category_id: '',
    description: '',
    vendor_or_recipient: '',
    amount: '',
    fund_id: '',
    financial_account_id: '',
    invoice_number: '',
  });

  async function load() {
    setLoading(true);
    try {
      const [expRes, catRes] = await Promise.all([
        apiFetch<{ expenses: Expense[] }>(`/expenses?status=${statusFilter}`),
        apiFetch<{
          expenseCategories: Array<{ id: string; name: string }>;
          funds: Array<{ id: string; name: string }>;
          accounts: Array<{ id: string; name: string }>;
        }>('/church/categories'),
      ]);
      setExpenses(expRes.expenses);
      setCategories(catRes.expenseCategories);
      setFunds(catRes.funds);
      setAccounts(catRes.accounts);
      setForm((f) => ({
        ...f,
        expense_category_id: f.expense_category_id || catRes.expenseCategories[0]?.id || '',
        fund_id: f.fund_id || catRes.funds[0]?.id || '',
        financial_account_id: f.financial_account_id || catRes.accounts[0]?.id || '',
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load expenses');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [statusFilter]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/expenses', {
        method: 'POST',
        body: JSON.stringify({ ...form, amount: Number(form.amount), submit_immediately: true }),
      });
      setShowModal(false);
      setForm((f) => ({ ...f, description: '', vendor_or_recipient: '', amount: '', invoice_number: '' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create expense');
    }
  }

  async function handleApprove(id: string) {
    try {
      await apiFetch(`/expenses/${id}/approve`, { method: 'POST', body: JSON.stringify({}) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approval failed');
    }
  }

  async function handleReject(id: string) {
    const reason = window.prompt('Enter rejection reason:');
    if (!reason) return;
    try {
      await apiFetch(`/expenses/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Rejection failed');
    }
  }

  async function handlePay(id: string) {
    try {
      await apiFetch(`/expenses/${id}/pay`, {
        method: 'POST',
        body: JSON.stringify({ financial_account_id: accounts[0]?.id, payment_method: 'Bank Transfer' }),
      });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment failed');
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this expense?')) return;
    try {
      await apiFetch(`/expenses/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  const statusBadge = (status: string) => {
    switch (status) {
      case 'paid':
        return 'bg-emerald-50 text-emerald-700';
      case 'approved':
        return 'bg-blue-50 text-blue-700';
      case 'pending_approval':
        return 'bg-amber-50 text-amber-700';
      case 'rejected':
        return 'bg-red-50 text-red-700';
      default:
        return 'bg-slate-100 text-slate-600';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">
            {defaultFilter === 'pending_approval' ? 'Expense Approvals' : 'Expense Management'}
          </h2>
          <p className="text-sm text-slate-500">Draft, submit, approve, and pay church expenses.</p>
        </div>
        <div className="flex items-center gap-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="all">All Statuses</option>
            <option value="pending_approval">Pending Approval</option>
            <option value="approved">Approved</option>
            <option value="paid">Paid</option>
            <option value="rejected">Rejected</option>
          </select>
          <button
            onClick={() => setShowModal(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-medium rounded-lg"
          >
            <Plus className="h-4 w-4" />
            New Expense
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <th className="py-3 px-4">Code</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Category & Description</th>
                <th className="py-3 px-4">Vendor</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-500">Loading...</td></tr>
              ) : expenses.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-500">No expenses found.</td></tr>
              ) : (
                expenses.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-indigo-700">{e.expense_code}</td>
                    <td className="py-3 px-4">{e.expense_date.slice(0, 10)}</td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-slate-900">{e.category_name}</div>
                      <div className="text-xs text-slate-500">{e.description}</div>
                    </td>
                    <td className="py-3 px-4 text-slate-700">{e.vendor_or_recipient}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{e.amount}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium capitalize ${statusBadge(e.status)}`}>
                        {e.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1">
                      {e.status === 'pending_approval' && (
                        <>
                          <button onClick={() => handleApprove(e.id)} className="inline-flex items-center gap-1 px-2 py-1 bg-emerald-600 text-white text-xs rounded hover:bg-emerald-700">
                            <CheckCircle2 className="h-3 w-3" /> Approve
                          </button>
                          <button onClick={() => handleReject(e.id)} className="inline-flex items-center gap-1 px-2 py-1 bg-red-600 text-white text-xs rounded hover:bg-red-700">
                            <XCircle className="h-3 w-3" /> Reject
                          </button>
                        </>
                      )}
                      {e.status === 'approved' && (
                        <button onClick={() => handlePay(e.id)} className="inline-flex items-center gap-1 px-2 py-1 bg-indigo-900 text-white text-xs rounded hover:bg-indigo-800">
                          <Banknote className="h-3 w-3" /> Mark Paid
                        </button>
                      )}
                      <button onClick={() => handleDelete(e.id)} className="inline-flex items-center p-1 text-red-600 hover:bg-red-50 rounded" title="Delete">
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

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Register Expense</h3>
              <button onClick={() => setShowModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
                  <input type="date" required value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amount *</label>
                  <input type="number" step="0.01" min="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
                  <select required value={form.expense_category_id} onChange={(e) => setForm({ ...form, expense_category_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fund *</label>
                  <select required value={form.fund_id} onChange={(e) => setForm({ ...form, fund_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                    {funds.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Vendor / Recipient *</label>
                <input required value={form.vendor_or_recipient} onChange={(e) => setForm({ ...form, vendor_or_recipient: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Description *</label>
                <textarea rows={2} required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium bg-indigo-900 hover:bg-indigo-800 text-white rounded-lg">Submit Expense</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
