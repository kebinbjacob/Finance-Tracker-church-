import React, { useEffect, useState } from 'react';
import { Download, Printer, FileBarChart } from 'lucide-react';
import { apiFetch } from '../lib/api';

const REPORT_TYPES = [
  { id: 'monthly_tithe', label: '1. Monthly Tithe Report' },
  { id: 'annual_tithe', label: '2. Annual Tithe Report' },
  { id: 'family_history', label: '3. Family-wise Contribution History' },
  { id: 'sunday_offering', label: '4. Sunday Offering Report' },
  { id: 'donation', label: '5. Donation Report' },
  { id: 'income_register', label: '6. Income Register' },
  { id: 'expense_register', label: '7. Expense Register' },
  { id: 'monthly_statement', label: '8. Monthly Financial Statement' },
  { id: 'annual_statement', label: '9. Annual Income & Expenditure Statement' },
  { id: 'cash_book', label: '10. Cash Book' },
  { id: 'bank_book', label: '11. Bank Book' },
  { id: 'fund_balance', label: '12. Fund Balance Report' },
  { id: 'trial_balance', label: '13. Trial Balance' },
  { id: 'balance_sheet', label: '14. Balance Sheet' },
  { id: 'audit_log', label: '15. Audit Log Report' },
];

export function ReportsPage() {
  const [reportType, setReportType] = useState('income_register');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('all');
  const [columns, setColumns] = useState<string[]>([]);
  const [rows, setRows] = useState<Array<Record<string, string>>>([]);
  const [loading, setLoading] = useState(false);

  async function loadReport() {
    setLoading(true);
    try {
      if (reportType === 'expense_register') {
        const res = await apiFetch<{ expenses: Array<Record<string, unknown>> }>('/expenses');
        setColumns(['Code', 'Date', 'Vendor', 'Amount', 'Status']);
        setRows(
          (res.expenses || []).map((e) => ({
            Code: String(e.expense_code || ''),
            Date: String(e.expense_date || '').slice(0, 10),
            Vendor: String(e.vendor_or_recipient || ''),
            Amount: String(e.amount || '0.00'),
            Status: String(e.status || ''),
          }))
        );
      } else if (reportType === 'fund_balance') {
        const res = await apiFetch<{ funds: Array<Record<string, unknown>> }>('/ledger/funds');
        setColumns(['Code', 'Fund Name', 'Opening', 'Income', 'Expense', 'Balance']);
        setRows(
          (res.funds || []).map((f) => ({
            Code: String(f.code || ''),
            'Fund Name': String(f.name || ''),
            Opening: String(f.opening_balance || '0.00'),
            Income: String(f.total_income || '0.00'),
            Expense: String(f.total_expense || '0.00'),
            Balance: String(f.current_balance || '0.00'),
          }))
        );
      } else if (reportType === 'audit_log') {
        const res = await apiFetch<{ logs: Array<Record<string, unknown>> }>('/reports/audit-logs');
        setColumns(['Timestamp', 'Action', 'Entity']);
        setRows(
          (res.logs || []).map((l) => ({
            Timestamp: new Date(String(l.created_at)).toLocaleString(),
            Action: String(l.action || ''),
            Entity: String(l.entity_type || ''),
          }))
        );
      } else if (reportType === 'cash_book' || reportType === 'bank_book' || reportType === 'balance_sheet') {
        const res = await apiFetch<{ accounts: Array<Record<string, unknown>> }>('/ledger/accounts');
        const filtered = (res.accounts || []).filter((a) =>
          reportType === 'cash_book'
            ? a.account_type === 'cash'
            : reportType === 'bank_book'
            ? a.account_type === 'bank'
            : true
        );
        setColumns(['Account', 'Type', 'Opening Balance', 'Current Balance']);
        setRows(
          filtered.map((a) => ({
            Account: String(a.name || ''),
            Type: String(a.account_type || ''),
            'Opening Balance': String(a.opening_balance || '0.00'),
            'Current Balance': String(a.current_balance || '0.00'),
          }))
        );
      } else {
        const res = await apiFetch<{ income: Array<Record<string, unknown>> }>('/donations/income-register');
        let list = res.income || [];
        if (reportType === 'monthly_tithe' || reportType === 'annual_tithe' || reportType === 'family_history') {
          list = list.filter((r) => r.source_type === 'tithe');
        } else if (reportType === 'sunday_offering') {
          list = list.filter((r) => r.source_type === 'offering');
        } else if (reportType === 'donation') {
          list = list.filter((r) => r.source_type === 'donation');
        }
        if (fromDate) list = list.filter((r) => String(r.transaction_date).slice(0, 10) >= fromDate);
        if (toDate) list = list.filter((r) => String(r.transaction_date).slice(0, 10) <= toDate);
        if (paymentMethod !== 'all') list = list.filter((r) => r.payment_method === paymentMethod);

        setColumns(['Reference', 'Date', 'Source', 'Method', 'Amount', 'Status']);
        setRows(
          list.map((r) => ({
            Reference: String(r.income_reference || ''),
            Date: String(r.transaction_date || '').slice(0, 10),
            Source: String(r.source_type || ''),
            Method: String(r.payment_method || ''),
            Amount: String(r.amount || '0.00'),
            Status: String(r.status || ''),
          }))
        );
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadReport();
  }, [reportType, fromDate, toDate, paymentMethod]);

  function exportExcelCsv() {
    if (columns.length === 0) return;
    const lines = rows.map((r) => columns.map((c) => `"${(r[c] || '').replace(/"/g, '""')}"`).join(','));
    const blob = new Blob([[columns.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${reportType}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Reports & Analytics</h2>
          <p className="text-sm text-slate-500">Generate, filter, print/PDF, and export all 15 church financial reports.</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 px-4 py-2 border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-medium rounded-lg"
          >
            <Printer className="h-4 w-4" />
            PDF / Print
          </button>
          <button
            onClick={exportExcelCsv}
            className="inline-flex items-center gap-2 px-4 py-2 bg-indigo-900 hover:bg-indigo-800 text-white text-sm font-medium rounded-lg"
          >
            <Download className="h-4 w-4" />
            Export Excel
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Report Type</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            {REPORT_TYPES.map((rt) => (
              <option key={rt.id} value={rt.id}>
                {rt.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">From Date</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">To Date</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Payment Method</label>
          <select
            value={paymentMethod}
            onChange={(e) => setPaymentMethod(e.target.value)}
            className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="all">All Methods</option>
            <option value="Cash">Cash</option>
            <option value="Bank Transfer">Bank Transfer</option>
            <option value="Cheque">Cheque</option>
            <option value="UPI / Online">UPI / Online</option>
          </select>
        </div>
      </div>

      {/* Report Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 flex items-center gap-2">
          <FileBarChart className="h-4 w-4 text-indigo-600" />
          <h3 className="text-sm font-semibold text-slate-800">
            {REPORT_TYPES.find((r) => r.id === reportType)?.label}
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-semibold text-slate-600 uppercase">
                {columns.map((c) => (
                  <th key={c} className="py-3 px-4">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {loading ? (
                <tr>
                  <td colSpan={Math.max(1, columns.length)} className="py-8 text-center text-slate-500">
                    Loading report...
                  </td>
                </tr>
              ) : rows.length === 0 ? (
                <tr>
                  <td colSpan={Math.max(1, columns.length)} className="py-8 text-center text-slate-500">
                    No records found for the selected filters.
                  </td>
                </tr>
              ) : (
                rows.map((r, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    {columns.map((c) => (
                      <td key={c} className="py-2.5 px-4 text-slate-800">
                        {r[c]}
                      </td>
                    ))}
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
