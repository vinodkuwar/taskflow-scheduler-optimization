import React from 'react';

export function StatusBadge({ status }) {
  const normalized = (status || 'pending').toLowerCase();
  const styles = {
    completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    optimal: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    feasible: 'bg-blue-50 text-blue-700 border-blue-200',
    scheduled: 'bg-blue-50 text-blue-700 border-blue-200',
    in_progress: 'bg-amber-50 text-amber-700 border-amber-200',
    pending: 'bg-slate-100 text-slate-700 border-slate-200',
    infeasible: 'bg-rose-50 text-rose-700 border-rose-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
        styles[normalized] || styles.pending
      }`}
    >
      {normalized.replace('_', ' ')}
    </span>
  );
}

export function PriorityBadge({ priority }) {
  const p = Number(priority) || 3;
  const styles = {
    5: 'bg-rose-50 text-rose-700 border-rose-200',
    4: 'bg-amber-50 text-amber-700 border-amber-200',
    3: 'bg-blue-50 text-blue-700 border-blue-200',
    2: 'bg-slate-100 text-slate-700 border-slate-200',
    1: 'bg-slate-50 text-slate-500 border-slate-200',
  };

  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${
        styles[p] || styles[3]
      }`}
    >
      P{p}
    </span>
  );
}
