import React, { useEffect, useState } from 'react';
import { Plus, AlertCircle, X, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface Donation {
  id: string;
  income_reference: string;
  transaction_date: string;
  donor_name: string | null;
  is_anonymous: boolean;
  category_name: string;
  fund_name: string;
  amount: string;
  payment_method: string;
}

export function DonationsPage() {
  const [donations, setDonations] = useState<Donation[]>([]);
  const [categories, setCategories] = useState<Array<{ id: string; name: string }>>([]);
  const [accounts, setAccounts] = useState<Array<{ id: string; name: string }>>([]);
  const [funds, setFunds] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({
    transaction_date: new Date().toISOString().slice(0, 10),
    donor_name: '',
    donor_contact: '',
    is_anonymous: false,
    income_category_id: '',
    fund_id: '',
    amount: '',
    payment_method: 'Cash',
    financial_account_id: '',
    remarks: '',
  });

  async function load() {
    setLoading(true);
    try {
      const [donRes, catRes] = await Promise.all([
        apiFetch<{ donations: Donation[] }>('/donations'),
        apiFetch<{
          incomeCategories: Array<{ id: string; name: string }>;
          accounts: Array<{ id: string; name: string }>;
          funds: Array<{ id: string; name: string }>;
        }>('/church/categories'),
      ]);
      setDonations(donRes.donations);
      setCategories(catRes.incomeCategories);
      setAccounts(catRes.accounts);
      setFunds(catRes.funds);
      setForm((f) => ({
        ...f,
        income_category_id: f.income_category_id || catRes.incomeCategories[2]?.id || catRes.incomeCategories[0]?.id || '',
        financial_account_id: f.financial_account_id || catRes.accounts[0]?.id || '',
        fund_id: f.fund_id || catRes.funds[0]?.id || '',
      }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load donations');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/donations', {
        method: 'POST',
        body: JSON.stringify({ ...form, amount: Number(form.amount) }),
      });
      setShowModal(false);
      setForm((f) => ({ ...f, donor_name: '', donor_contact: '', amount: '', remarks: '' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record donation');
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this donation?')) return;
    try {
      await apiFetch(`/donations/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Donations & Contributions</h2>
          <p className="text-sm text-slate-500">Track general, building, mission, and special donations.</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-medium rounded-lg"
        >
          <Plus className="h-4 w-4" />
          Record Donation
        </button>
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
                <th className="py-3 px-4">Receipt</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Donor</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Fund</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-500">Loading...</td></tr>
              ) : donations.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-500">No donations recorded yet.</td></tr>
              ) : (
                donations.map((d) => (
                  <tr key={d.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-indigo-700">{d.income_reference}</td>
                    <td className="py-3 px-4">{d.transaction_date.slice(0, 10)}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{d.is_anonymous ? 'Anonymous' : d.donor_name || '—'}</td>
                    <td className="py-3 px-4 text-slate-600">{d.category_name}</td>
                    <td className="py-3 px-4 text-slate-600">{d.fund_name}</td>
                    <td className="py-3 px-4 font-semibold text-emerald-700">{d.amount}</td>
                    <td className="py-3 px-4 text-right">
                      <button onClick={() => handleDelete(d.id)} className="p-1 text-red-600 hover:bg-red-50 rounded" title="Delete">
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
              <h3 className="text-lg font-bold text-slate-900">Record Donation</h3>
              <button onClick={() => setShowModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="flex items-center gap-2">
                <input type="checkbox" id="anon" checked={form.is_anonymous} onChange={(e) => setForm({ ...form, is_anonymous: e.target.checked })} />
                <label htmlFor="anon" className="text-sm text-slate-700">Anonymous Donation</label>
              </div>
              {!form.is_anonymous && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Donor Name</label>
                    <input value={form.donor_name} onChange={(e) => setForm({ ...form, donor_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">Contact</label>
                    <input value={form.donor_contact} onChange={(e) => setForm({ ...form, donor_contact: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                  </div>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
                  <input type="date" required value={form.transaction_date} onChange={(e) => setForm({ ...form, transaction_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amount *</label>
                  <input type="number" step="0.01" min="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Category *</label>
                  <select required value={form.income_category_id} onChange={(e) => setForm({ ...form, income_category_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                    {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fund *</label>
                  <select required value={form.fund_id} onChange={(e) => setForm({ ...form, fund_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                    {funds.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Account *</label>
                  <select required value={form.financial_account_id} onChange={(e) => setForm({ ...form, financial_account_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Method</label>
                  <select value={form.payment_method} onChange={(e) => setForm({ ...form, payment_method: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                    <option value="Cash">Cash</option>
                    <option value="Bank Transfer">Bank Transfer</option>
                    <option value="Cheque">Cheque</option>
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium bg-indigo-900 hover:bg-indigo-800 text-white rounded-lg">Save Donation</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
