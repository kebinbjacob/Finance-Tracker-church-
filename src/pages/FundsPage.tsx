import React, { useEffect, useState } from 'react';
import { Wallet, Lock, Unlock, Plus, ArrowLeftRight, AlertCircle, X, Pencil } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface Fund {
  id: string;
  code: string;
  name: string;
  description: string | null;
  is_restricted: boolean;
  opening_balance: string;
  total_income: string;
  total_expense: string;
  current_balance: string;
}

export function FundsPage() {
  const [funds, setFunds] = useState<Fund[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [editingFund, setEditingFund] = useState<Fund | null>(null);
  const [showTransfer, setShowTransfer] = useState(false);

  const [createForm, setCreateForm] = useState({
    name: '',
    code: '',
    opening_balance: '0',
    is_restricted: false,
    description: '',
  });

  const [transferForm, setTransferForm] = useState({
    from_fund_id: '',
    to_fund_id: '',
    amount: '',
    transfer_date: new Date().toISOString().slice(0, 10),
    description: '',
  });

  async function load() {
    setLoading(true);
    try {
      const res = await apiFetch<{ funds: Fund[] }>('/ledger/funds');
      setFunds(res.funds);
      if (res.funds.length >= 2) {
        setTransferForm((f) => ({
          ...f,
          from_fund_id: f.from_fund_id || res.funds[0].id,
          to_fund_id: f.to_fund_id || res.funds[1].id,
        }));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load funds');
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
      await apiFetch('/ledger/funds', {
        method: 'POST',
        body: JSON.stringify({ ...createForm, opening_balance: Number(createForm.opening_balance || 0) }),
      });
      setShowCreate(false);
      setCreateForm({ name: '', code: '', opening_balance: '0', is_restricted: false, description: '' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create fund');
    }
  }

  async function handleUpdateFund(e: React.FormEvent) {
    e.preventDefault();
    if (!editingFund) return;
    setError('');
    try {
      await apiFetch(`/ledger/funds/${editingFund.id}`, {
        method: 'PUT',
        body: JSON.stringify({
          name: editingFund.name,
          code: editingFund.code,
          opening_balance: Number(editingFund.opening_balance || 0),
          is_restricted: editingFund.is_restricted,
          description: editingFund.description,
        }),
      });
      setEditingFund(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update fund');
    }
  }

  async function handleTransfer(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/ledger/funds/transfer', {
        method: 'POST',
        body: JSON.stringify({ ...transferForm, amount: Number(transferForm.amount) }),
      });
      setShowTransfer(false);
      setTransferForm((f) => ({ ...f, amount: '', description: '' }));
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to transfer between funds');
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Fund Management</h2>
          <p className="text-sm text-slate-500">Create funds, track restricted balances, and transfer between funds.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowTransfer(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg"
          >
            <ArrowLeftRight className="h-4 w-4" />
            Fund Transfer
          </button>
          <button
            onClick={() => setShowCreate(true)}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-medium rounded-lg"
          >
            <Plus className="h-4 w-4" />
            New Fund
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-red-700 text-sm flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {loading ? (
        <div className="text-sm text-slate-500">Loading funds...</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {funds.map((f) => (
            <div key={f.id} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                  {f.code}
                </span>
                <div className="flex items-center gap-2">
                  <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${
                    f.is_restricted ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
                  }`}>
                    {f.is_restricted ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                    {f.is_restricted ? 'Restricted' : 'Unrestricted'}
                  </span>
                  <button
                    onClick={() => setEditingFund({ ...f })}
                    className="p-1 text-slate-400 hover:text-indigo-700 rounded"
                    title="Edit fund"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-indigo-600" />
                  {f.name}
                </h3>
                <p className="text-2xl font-bold text-slate-900 mt-2">{f.current_balance}</p>
              </div>
              <div className="text-xs text-slate-500 flex justify-between pt-2 border-t border-slate-100">
                <span>Open: {Number(f.opening_balance).toFixed(2)}</span>
                <span>In: {Number(f.total_income).toFixed(2)}</span>
                <span>Out: {Number(f.total_expense).toFixed(2)}</span>
              </div>
            </div>
          ))}
        </div>
      )}

      {showCreate && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Create Fund</h3>
              <button onClick={() => setShowCreate(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreate} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fund Name *</label>
                  <input required value={createForm.name} onChange={(e) => setCreateForm({ ...createForm, name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Code *</label>
                  <input required value={createForm.code} onChange={(e) => setCreateForm({ ...createForm, code: e.target.value })} placeholder="YTH" className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm uppercase" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Opening Balance</label>
                <input type="number" step="0.01" min="0" value={createForm.opening_balance} onChange={(e) => setCreateForm({ ...createForm, opening_balance: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={createForm.is_restricted} onChange={(e) => setCreateForm({ ...createForm, is_restricted: e.target.checked })} />
                Restricted Fund
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowCreate(false)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium bg-indigo-900 hover:bg-indigo-800 text-white rounded-lg">Create Fund</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {editingFund && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Edit Fund</h3>
              <button onClick={() => setEditingFund(null)} className="p-1 text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleUpdateFund} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Fund Name *</label>
                  <input required value={editingFund.name} onChange={(e) => setEditingFund({ ...editingFund, name: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Code *</label>
                  <input required value={editingFund.code} onChange={(e) => setEditingFund({ ...editingFund, code: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm uppercase" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Opening Balance</label>
                <input type="number" step="0.01" min="0" value={editingFund.opening_balance} onChange={(e) => setEditingFund({ ...editingFund, opening_balance: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
              </div>
              <label className="flex items-center gap-2 text-sm text-slate-700">
                <input type="checkbox" checked={editingFund.is_restricted} onChange={(e) => setEditingFund({ ...editingFund, is_restricted: e.target.checked })} />
                Restricted Fund
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setEditingFund(null)} className="px-4 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg">Cancel</button>
                <button type="submit" className="px-4 py-2 text-sm font-medium bg-indigo-900 hover:bg-indigo-800 text-white rounded-lg">Save Changes</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showTransfer && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-slate-900">Transfer Between Funds</h3>
              <button onClick={() => setShowTransfer(false)} className="p-1 text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleTransfer} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">From Fund *</label>
                <select required value={transferForm.from_fund_id} onChange={(e) => setTransferForm({ ...transferForm, from_fund_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                  {funds.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.current_balance})</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">To Fund *</label>
                <select required value={transferForm.to_fund_id} onChange={(e) => setTransferForm({ ...transferForm, to_fund_id: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm">
                  {funds.map((f) => <option key={f.id} value={f.id}>{f.name} ({f.current_balance})</option>)}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Amount *</label>
                  <input type="number" step="0.01" min="0.01" required value={transferForm.amount} onChange={(e) => setTransferForm({ ...transferForm, amount: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Date *</label>
                  <input type="date" required value={transferForm.transfer_date} onChange={(e) => setTransferForm({ ...transferForm, transfer_date: e.target.value })} className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm" />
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
