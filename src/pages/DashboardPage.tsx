import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Landmark,
  CalendarCheck,
  HeartHandshake,
  Gift,
  Scale,
  Clock,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { apiFetch } from '../lib/api';

interface ChurchInfo {
  name: string;
  currency: string;
}

interface Summary {
  totalIncome: string;
  totalExpenses: string;
  netSurplus: string;
  cashBalance: string;
  bankBalance: string;
  monthlyTithe: string;
  sundayOffering: string;
  otherDonations: string;
}

interface IncomeRow {
  id: string;
  income_reference: string;
  transaction_date: string;
  source_type: string;
  amount: string;
  payment_method: string;
}

interface ExpenseRow {
  id: string;
  expense_code: string;
  expense_date: string;
  vendor_or_recipient: string;
  amount: string;
  status: string;
}

export function DashboardPage() {
  const [church, setChurch] = useState<ChurchInfo | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [recentIncome, setRecentIncome] = useState<IncomeRow[]>([]);
  const [pendingExpenses, setPendingExpenses] = useState<ExpenseRow[]>([]);

  useEffect(() => {
    Promise.all([
      apiFetch<{ church: ChurchInfo | null }>('/church'),
      apiFetch<Summary>('/reports/summary'),
      apiFetch<{ income: IncomeRow[] }>('/donations/income-register'),
      apiFetch<{ expenses: ExpenseRow[] }>('/expenses?status=pending_approval'),
    ])
      .then(([cRes, sRes, iRes, eRes]) => {
        setChurch(cRes.church);
        setSummary(sRes);
        setRecentIncome((iRes.income || []).slice(0, 5));
        setPendingExpenses((eRes.expenses || []).slice(0, 5));
      })
      .catch(() => {});
  }, []);

  const currency = church?.currency || 'USD';

  const cards = [
    { label: 'Total Income', value: `${currency} ${summary?.totalIncome || '0.00'}`, icon: TrendingUp, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'Total Expenses', value: `${currency} ${summary?.totalExpenses || '0.00'}`, icon: TrendingDown, color: 'text-red-600 bg-red-50' },
    { label: 'Net Surplus', value: `${currency} ${summary?.netSurplus || '0.00'}`, icon: Scale, color: 'text-indigo-600 bg-indigo-50' },
    { label: 'Cash Balance', value: `${currency} ${summary?.cashBalance || '0.00'}`, icon: Wallet, color: 'text-slate-700 bg-slate-100' },
    { label: 'Bank Balance', value: `${currency} ${summary?.bankBalance || '0.00'}`, icon: Landmark, color: 'text-slate-700 bg-slate-100' },
    { label: 'Monthly Tithe Collection', value: `${currency} ${summary?.monthlyTithe || '0.00'}`, icon: CalendarCheck, color: 'text-emerald-600 bg-emerald-50' },
    { label: 'Sunday Offering Collection', value: `${currency} ${summary?.sundayOffering || '0.00'}`, icon: HeartHandshake, color: 'text-indigo-600 bg-indigo-50' },
    { label: 'Other Donations', value: `${currency} ${summary?.otherDonations || '0.00'}`, icon: Gift, color: 'text-amber-600 bg-amber-50' },
  ];

  const totalIncNum = Number(summary?.totalIncome || 0) || 1;
  const tithePct = Math.round((Number(summary?.monthlyTithe || 0) / totalIncNum) * 100);
  const offeringPct = Math.round((Number(summary?.sundayOffering || 0) / totalIncNum) * 100);
  const donationPct = Math.round((Number(summary?.otherDonations || 0) / totalIncNum) * 100);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-slate-900">
          {church ? `${church.name} — Dashboard` : 'Financial Dashboard'}
        </h2>
        <p className="text-sm text-slate-500">Live financial overview across tithes, offerings, donations, expenses, and accounts.</p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-xl border border-slate-200 p-5 flex items-start justify-between shadow-xs"
            >
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{card.label}</p>
                <p className="text-xl font-bold text-slate-900 mt-2">{card.value}</p>
              </div>
              <div className={`p-2.5 rounded-lg ${card.color}`}>
                <Icon className="h-5 w-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Income Breakdown & Recent Activity */}
      <div className="bg-white rounded-xl border border-slate-200 p-5">
        <h3 className="text-sm font-semibold text-slate-800 mb-4">Financial Overview (Income vs Expenses)</h3>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={[
                { name: 'Tithes', amount: Number(summary?.monthlyTithe || 0) },
                { name: 'Offerings', amount: Number(summary?.sundayOffering || 0) },
                { name: 'Donations', amount: Number(summary?.otherDonations || 0) },
                { name: 'Expenses', amount: Number(summary?.totalExpenses || 0) },
              ]}
            >
              <XAxis dataKey="name" tick={{ fontSize: 12 }} />
              <YAxis tick={{ fontSize: 12 }} />
              <Tooltip />
              <Bar dataKey="amount" fill="#312e81" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <h3 className="text-sm font-semibold text-slate-800">Income Breakdown</h3>
          <div className="space-y-3">
            <div>
              <div className="flex justify-between text-xs font-medium text-slate-600 mb-1">
                <span>Monthly Tithe</span>
                <span>{tithePct}%</span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-emerald-500 rounded-full" style={{ width: `${tithePct}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs font-medium text-slate-600 mb-1">
                <span>Sunday Offerings</span>
                <span>{offeringPct}%</span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-500 rounded-full" style={{ width: `${offeringPct}%` }} />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs font-medium text-slate-600 mb-1">
                <span>Donations & Contributions</span>
                <span>{donationPct}%</span>
              </div>
              <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                <div className="h-full bg-amber-500 rounded-full" style={{ width: `${donationPct}%` }} />
              </div>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-800">Recent Income</h3>
          {recentIncome.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No income transactions recorded yet.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {recentIncome.map((r) => (
                <div key={r.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-mono font-semibold text-indigo-700">{r.income_reference}</p>
                    <p className="text-slate-500 capitalize">{r.source_type} • {r.transaction_date.slice(0, 10)}</p>
                  </div>
                  <span className="font-semibold text-emerald-700">+{currency} {r.amount}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
            <Clock className="h-4 w-4 text-amber-500" />
            Pending Expense Approvals
          </h3>
          {pendingExpenses.length === 0 ? (
            <p className="text-xs text-slate-500 py-4">No expenses pending approval.</p>
          ) : (
            <div className="divide-y divide-slate-100 text-xs">
              {pendingExpenses.map((e) => (
                <div key={e.id} className="py-2.5 flex items-center justify-between">
                  <div>
                    <p className="font-mono font-semibold text-slate-800">{e.expense_code}</p>
                    <p className="text-slate-500">{e.vendor_or_recipient}</p>
                  </div>
                  <span className="font-semibold text-amber-700">{currency} {e.amount}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
