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
} from 'lucide-react';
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

export function DashboardPage() {
  const [church, setChurch] = useState<ChurchInfo | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);

  useEffect(() => {
    Promise.all([
      apiFetch<{ church: ChurchInfo }>('/church'),
      apiFetch<Summary>('/reports/summary'),
    ])
      .then(([cRes, sRes]) => {
        setChurch(cRes.church);
        setSummary(sRes);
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
    </div>
  );
}
