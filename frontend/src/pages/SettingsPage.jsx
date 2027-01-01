import React, { useEffect, useState } from 'react';
import { Save, CheckCircle2, Server } from 'lucide-react';
import { api } from '../services/api';

export function SettingsPage({ settings, onUpdateSettings }) {
  const [form, setForm] = useState(settings);
  const [savedToast, setSavedToast] = useState(false);
  const [health, setHealth] = useState(null);

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth({ status: 'unreachable' }));
  }, []);

  const handleSave = (e) => {
    e.preventDefault();
    onUpdateSettings({
      algorithm: form.algorithm,
      horizon_hours: Number(form.horizon_hours),
      time_limit_seconds: Number(form.time_limit_seconds),
      lateness_weight: Number(form.lateness_weight),
      makespan_weight: Number(form.makespan_weight),
    });
    setSavedToast(true);
    setTimeout(() => setSavedToast(false), 2500);
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Solver &amp; Platform Settings</h1>
        <p className="text-sm text-slate-500">
          Configure optimization engine defaults, objective weights, and time limits
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="space-y-4 rounded-xl border border-slate-200 bg-white p-6 shadow-sm"
      >
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-600">Default Engine</label>
            <select
              value={form.algorithm}
              onChange={(e) => setForm({ ...form, algorithm: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            >
              <option value="cpsat">Google OR-Tools CP-SAT</option>
              <option value="greedy">Greedy Priority Heuristic</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              Planning Horizon (hours)
            </label>
            <input
              type="number"
              min={24}
              max={336}
              value={form.horizon_hours}
              onChange={(e) => setForm({ ...form, horizon_hours: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              CP-SAT Time Limit (seconds)
            </label>
            <input
              type="number"
              step="0.5"
              min={0.5}
              max={120}
              value={form.time_limit_seconds}
              onChange={(e) => setForm({ ...form, time_limit_seconds: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              Weighted Lateness Coefficient
            </label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={1000}
              value={form.lateness_weight}
              onChange={(e) => setForm({ ...form, lateness_weight: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600">
              Makespan Coefficient
            </label>
            <input
              type="number"
              step="0.5"
              min={0}
              max={1000}
              value={form.makespan_weight}
              onChange={(e) => setForm({ ...form, makespan_weight: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex items-center justify-between pt-2">
          {savedToast ? (
            <span className="inline-flex items-center gap-1.5 text-sm font-medium text-emerald-600">
              <CheckCircle2 className="h-4 w-4" /> Settings saved
            </span>
          ) : (
            <span />
          )}
          <button
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Save className="h-4 w-4" /> Save Preferences
          </button>
        </div>
      </form>

      {/* Backend Health Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Server className="h-4 w-4 text-blue-600" />
          Backend API Health
        </div>
        {health ? (
          <div className="mt-3 grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
            <div>
              <span className="text-slate-500">Status</span>
              <div className="font-bold text-emerald-600 uppercase">{health.status}</div>
            </div>
            <div>
              <span className="text-slate-500">Tasks in DB</span>
              <div className="font-bold text-slate-800">{health.tasks_count ?? '—'}</div>
            </div>
            <div>
              <span className="text-slate-500">Resources in DB</span>
              <div className="font-bold text-slate-800">{health.resources_count ?? '—'}</div>
            </div>
            <div>
              <span className="text-slate-500">Saved Runs</span>
              <div className="font-bold text-slate-800">{health.runs_count ?? '—'}</div>
            </div>
          </div>
        ) : (
          <p className="mt-2 text-xs text-slate-400">Checking backend health...</p>
        )}
      </div>
    </div>
  );
}
