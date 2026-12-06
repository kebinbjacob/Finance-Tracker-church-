import React, { useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';

interface IncomeRow {
  id: string;
  income_reference: string;
  transaction_date: string;
  source_type: string;
  category_name: string;
  amount: string;
  account_name: string;
  payment_method: string;
  fund_name: string;
  entered_by_name: string;
  status: string;
}

export function IncomePage() {
  const [rows, setRows] = useState<IncomeRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ income: IncomeRow[] }>('/donations/income-register')
      .then((res) => setRows(res.income))
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Centralized Income Register</h2>
        <p className="text-sm text-slate-500">Unified view of all posted tithes, Sunday offerings, and donations.</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <th className="py-3 px-4">Reference</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Account</th>
                <th className="py-3 px-4">Fund</th>
                <th className="py-3 px-4">Amount</th>
                <th className="py-3 px-4">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-500">Loading...</td></tr>
              ) : rows.length === 0 ? (
                <tr><td colSpan={7} className="py-8 text-center text-slate-500">No income transactions yet.</td></tr>
              ) : (
                rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="py-3 px-4 font-mono text-xs font-semibold text-indigo-700">{r.income_reference}</td>
                    <td className="py-3 px-4">{r.transaction_date.slice(0, 10)}</td>
                    <td className="py-3 px-4 font-medium text-slate-900">{r.category_name}</td>
                    <td className="py-3 px-4 text-slate-600">{r.account_name}</td>
                    <td className="py-3 px-4 text-slate-600">{r.fund_name}</td>
                    <td className="py-3 px-4 font-semibold text-emerald-700">{r.amount}</td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
                        r.status === 'posted' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                      }`}>
                        {r.status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
