import React, { useEffect, useState } from 'react';
import { Wallet, Lock, Unlock } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface Fund {
  id: string;
  code: string;
  name: string;
  is_restricted: boolean;
  opening_balance: string;
  total_income: string;
  total_expense: string;
  current_balance: string;
}

export function FundsPage() {
  const [funds, setFunds] = useState<Fund[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ funds: Fund[] }>('/ledger/funds')
      .then((res) => setFunds(res.funds))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Fund Management</h2>
        <p className="text-sm text-slate-500">Track restricted and unrestricted church fund balances.</p>
      </div>

      {loading ? (
        <div className="text-sm text-slate-500">Loading funds...</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {funds.map((f) => (
            <div key={f.id} className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-mono font-semibold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                  {f.code}
                </span>
                <span className={`inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 rounded-full ${
                  f.is_restricted ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'
                }`}>
                  {f.is_restricted ? <Lock className="h-3 w-3" /> : <Unlock className="h-3 w-3" />}
                  {f.is_restricted ? 'Restricted' : 'Unrestricted'}
                </span>
              </div>
              <div>
                <h3 className="font-semibold text-slate-900 flex items-center gap-2">
                  <Wallet className="h-4 w-4 text-indigo-600" />
                  {f.name}
                </h3>
                <p className="text-2xl font-bold text-slate-900 mt-2">{f.current_balance}</p>
              </div>
              <div className="text-xs text-slate-500 flex justify-between pt-2 border-t border-slate-100">
                <span>In: {Number(f.total_income).toFixed(2)}</span>
                <span>Out: {Number(f.total_expense).toFixed(2)}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
