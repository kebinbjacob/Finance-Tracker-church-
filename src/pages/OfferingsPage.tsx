import React, { useEffect, useState } from 'react';
import { Plus, CheckCircle2, AlertCircle, X, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface Offering {
  id: string;
  session_reference: string;
  offering_date: string;
  service_type: string;
  service_name: string;
  status: string;
  collector_name: string;
  verifier_name: string | null;
  total_amount: string;
  account_name: string;
  fund_name: string;
}

export function OfferingsPage() {
  const [offerings, setOfferings] = useState<Offering[]>([]);
  const [accounts, setAccounts] = useState<Array<{ id: string; name: string }>>([]);
  const [funds, setFunds] = useState<Array<{ id: string; name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showModal, setShowModal] = useState(false);

  const [form, setForm] = useState({
    offering_date: new Date().toISOString().slice(0, 10),
    service_type: 'morning' as 'morning' | 'evening' | 'special' | 'other',
    service_name: 'Sunday Morning Service',
    collector_name: '',
    cash_amount: '0',
    bank_transfer_amount: '0',
    cheque_amount: '0',
    other_amount: '0',
    financial_account_id: '',
    fund_id: '',
    remarks: '',
  });

  async function load() {
    setLoading(true);
    try {
      const [offRes, catRes] = await Promise.all([
        apiFetch<{ offerings: Offering[] }>('/offerings'),
        apiFetch<{ accounts: Array<{ id: string; name: string }>; funds: Array<{ id: string; name: string }> }>('/church/categories'),
      ]);
      setOfferings(offRes.offerings);
      setAccounts(catRes.accounts);
      setFunds(catRes.funds);
      if (catRes.accounts.length && !form.financial_account_id) {
        setForm((f) => ({ ...f, financial_account_id: catRes.accounts[0].id }));
      }
      if (catRes.funds.length && !form.fund_id) {
        setForm((f) => ({ ...f, fund_id: catRes.funds[0].id }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load offerings');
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
      await apiFetch('/offerings', {
        method: 'POST',
        body: JSON.stringify({
          ...form,
          cash_amount: Number(form.cash_amount || 0),
          bank_transfer_amount: Number(form.bank_transfer_amount || 0),
          cheque_amount: Number(form.cheque_amount || 0),
          other_amount: Number(form.other_amount || 0),
        }),
      });
      setShowModal(false);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create offering');
    }
  }

  async function handleVerify(id: string) {
    try {
      await apiFetch(`/offerings/${id}/verify`, { method: 'POST', body: JSON.stringify({}) });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed');
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm('Delete this offering session?')) return;
    try {
      await apiFetch(`/offerings/${id}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Sunday Offerings</h2>
          <p className="text-sm text-slate-500">Record worship service offerings and verify before final posting.</p>
        </div>
        <button
          onClick={() => setShowModal(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-medium rounded-lg"
        >
          <Plus className="h-4 w-4" />
          New Collection Session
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
                <th className="py-3 px-4">Reference</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Service</th>
                <th className="py-3 px-4">Collector</th>
                <th className="py-3 px-4">Total</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-500">Loading...</td></tr>
              ) : offerings.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-500">No offering sessions recorded yet.</td></tr>
              ) : (
                offerings.map((o) => (
                  <tr key={o.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-indigo-700">{o.session_reference}</td>
                    <td className="py-3 px-4">{o.offering_date.slice(0, 10)}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{o.service_name}</td>
                    <td className="py-3 px-4 text-slate-600">{o.collector_name}</td>
                    <td className="py-3 px-4 font-semibold text-slate-900">{o.total_amount}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        o.status === 'posted' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                      }`}>
                        {o.status === 'posted' ? 'Posted' : 'Pending Verification'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right space-x-1">
                      {o.status === 'pending_verification' && (
                        <button
                          onClick={() => handleVerify(o.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium rounded"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Verify & Post
                        </button>
                      )}
                      <button
                        onClick={() => handleDelete(o.id)}
                        className="inline-flex items-center gap-1 px-2 py-1 text-red-600 hover:bg-red-50 text-xs rounded"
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

      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-lg w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">New Offering Collection</h3>
              <button onClick={() => setShowModal(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
                  <input type="date" required value={form.offering_date} onChange={(e) => setForm({ ...form, offering_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Service Type</label>
                  <select value={form.service_type} onChange={(e) => setForm({ ...form, service_type: e.target.value as 'morning' | 'evening' | 'special' | 'other' })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                    <option value="morning">Morning Service</option>
                    <option value="evening">Evening Service</option>
                    <option value="special">Special Service</option>
                    <option value="other">Other</option>
                  </select>
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Service Name *</label>
                  <input required value={form.service_name} onChange={(e) => setForm({ ...form, service_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
                <div className="col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">Collector Name *</label>
                  <input required value={form.collector_name} onChange={(e) => setForm({ ...form, collector_name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Cash Amount</label>
                  <input type="number" step="0.01" min="0" value={form.cash_amount} onChange={(e) => setForm({ ...form, cash_amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Bank Transfer</label>
                  <input type="number" step="0.01" min="0" value={form.bank_transfer_amount} onChange={(e) => setForm({ ...form, bank_transfer_amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Account *</label>
                  <select required value={form.financial_account_id} onChange={(e) => setForm({ ...form, financial_account_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                    {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fund *</label>
                  <select required value={form.fund_id} onChange={(e) => setForm({ ...form, fund_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                    {funds.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowModal(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium bg-indigo-900 hover:bg-indigo-800 text-white rounded-lg">Save Session</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
