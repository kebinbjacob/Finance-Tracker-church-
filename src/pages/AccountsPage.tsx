import React, { useEffect, useState } from 'react';
import { Landmark, Wallet, ArrowLeftRight, AlertCircle, X } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface Account {
  id: string;
  name: string;
  account_type: 'cash' | 'bank';
  account_number: string | null;
  bank_name: string | null;
  current_balance: string;
}

export function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showTransfer, setShowTransfer] = useState(false);
  const [form, setForm] = useState({
    from_account_id: '',
    to_account_id: '',
    amount: '',
    transfer_date: new Date().toISOString().slice(0, 10),
    remarks: '',
  });

  async function load() {
    setLoading(true);
    try {
      const res = await apiFetch<{ accounts: Account[] }>('/ledger/accounts');
      setAccounts(res.accounts);
      if (res.accounts.length >= 2) {
        setForm((f) => ({
          ...f,
          from_account_id: f.from_account_id || res.accounts[0].id,
          to_account_id: f.to_account_id || res.accounts[1].id,
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load accounts');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/ledger/accounts/transfer', {
        method: 'POST',
        body: JSON.stringify({ ...form, amount: Number(form.amount) }),
      });
      setShowTransfer(false);
      setForm((f) => ({ ...f, amount: '', remarks: '' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Transfer failed');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Cash & Bank Accounts</h2>
          <p className="text-sm text-slate-500">Monitor cash and bank balances and record internal account transfers.</p>
        </div>
        <button
          onClick={() => setShowTransfer(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-medium rounded-lg"
        >
          <ArrowLeftRight className="h-4 w-4" />
          Account Transfer
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-slate-500">Loading accounts...</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {accounts.map((a) => (
            <div key={a.id} className="bg-white rounded-xl border border-slate-200 p-5 flex items-start justify-between">
              <div>
                <span className="text-xs uppercase font-semibold text-slate-500">{a.account_type}</span>
                <h3 className="font-semibold text-slate-900 mt-1">{a.name}</h3>
                <p className="text-2xl font-bold text-indigo-900 mt-2">{a.current_balance}</p>
              </div>
              <div className="p-2.5 rounded-lg bg-indigo-50 text-indigo-700">
                {a.account_type === 'bank' ? <Landmark className="h-5 w-5" /> : <Wallet className="h-5 w-5" />}
              </div>
            </div>
          ))}
        </div>
      )}

      {showTransfer && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Internal Account Transfer</h3>
              <button onClick={() => setShowTransfer(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleTransfer} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">From Account *</label>
                <select required value={form.from_account_id} onChange={(e) => setForm({ ...form, from_account_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.current_balance})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">To Account *</label>
                <select required value={form.to_account_id} onChange={(e) => setForm({ ...form, to_account_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name} ({a.current_balance})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amount *</label>
                  <input type="number" step="0.01" min="0.01" required value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
                  <input type="date" required value={form.transfer_date} onChange={(e) => setForm({ ...form, transfer_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowTransfer(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium bg-indigo-900 hover:bg-indigo-800 text-white rounded-lg">Transfer</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
