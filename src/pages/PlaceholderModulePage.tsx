import React from 'react';
import { Construction } from 'lucide-react';

export function PlaceholderModulePage({ title, phase }: { title: string; phase: string }) {
  return (
    <div className="bg-white rounded-xl border border-slate-200 p-8 text-center max-w-lg mx-auto mt-8">
      <div className="h-12 w-12 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto mb-4">
        <Construction className="h-6 w-6" />
      </div>
      <h2 className="text-lg font-bold text-slate-900">{title}</h2>
      <p className="text-sm text-slate-500 mt-2">
        Scheduled for {phase}. Database tables are ready; API endpoints and UI will be implemented next.
      </p>
    </div>
  );
}
