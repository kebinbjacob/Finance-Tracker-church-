import React, { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { apiFetch } from '../lib/api';

interface IncomeRow {
  income_reference: string;
  transaction_date: string;
  category_name: string;
  fund_name: string;
  account_name: string;
  amount: string;
  status: string;
}

export function ReportsPage() {
  const [income, setIncome] = useState<IncomeRow[]>([]);

  useEffect(() => {
    apiFetch<{ income: IncomeRow[] }>('/donations/income-register')
      .then((res) => setIncome(res.income))
      .catch(() => {});
  }, []);

  function exportCsv() {
    const header = ['Reference', 'Date', 'Category', 'Fund', 'Account', 'Amount', 'Status'];
    const lines = income.map((r) =>
      [r.income_reference, r.transaction_date.slice(0, 10), r.category_name, r.fund_name, r.account_name, r.amount, r.status].join(',')
    );
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `church-income-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Reports & Analytics</h2>
          <p className="text-sm text-slate-500">Export financial statements, income registers, and print-friendly reports.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg"
          >
            <Printer className="h-4 w-4" />
            Print
          </button>
          <button
            onClick={exportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-medium rounded-lg"
          >
            <Download className="h-4 w-4" />
            Export CSV / Excel
          </button>
        </div>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50">
          <h3 className="text-sm font-semibold text-slate-800">Income Register Report</h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                <th className="py-3 px-4">Reference</th>
                <th className="py-3 px-4">Date</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Fund</th>
                <th className="py-3 px-4">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {income.length === 0 ? (
                <tr><td colSpan={5} className="py-8 text-center text-slate-500">No records to display.</td></tr>
              ) : (
                income.map((r) => (
                  <tr key={r.income_reference}>
                    <td className="py-2.5 px-4 font-mono text-xs">{r.income_reference}</td>
                    <td className="py-2.5 px-4">{r.transaction_date.slice(0, 10)}</td>
                    <td className="py-2.5 px-4">{r.category_name}</td>
                    <td className="py-2.5 px-4">{r.fund_name}</td>
                    <td className="py-2.5 px-4 font-semibold">{r.amount}</td>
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
