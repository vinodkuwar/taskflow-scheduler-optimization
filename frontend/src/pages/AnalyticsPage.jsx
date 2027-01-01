import React from 'react';
import { Download, Play } from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { api } from '../services/api';
import { StatusBadge } from '../components/StatusBadge';

export function AnalyticsPage({ analytics, solving, onRunOptimization }) {
  const greedy = analytics?.latest_greedy;
  const cpsat = analytics?.latest_cpsat;
  const recentRuns = analytics?.recent_runs || [];

  const comparisonData = [
    {
      metric: 'Total Lateness (h)',
      Greedy: greedy?.total_lateness_hours ?? 0,
      'CP-SAT': cpsat?.total_lateness_hours ?? 0,
    },
    {
      metric: 'Makespan (h)',
      Greedy: greedy?.makespan_hours ?? 0,
      'CP-SAT': cpsat?.makespan_hours ?? 0,
    },
    {
      metric: 'On-Time (%)',
      Greedy: greedy?.on_time_percentage ?? 0,
      'CP-SAT': cpsat?.on_time_percentage ?? 0,
    },
    {
      metric: 'Utilization (%)',
      Greedy: greedy?.resource_utilization ?? 0,
      'CP-SAT': cpsat?.resource_utilization ?? 0,
    },
  ];

  const workloadData = (cpsat?.kpis?.resource_breakdown || greedy?.kpis?.resource_breakdown || []).map(
    (r) => ({
      name: r.resource_id,
      Assigned: r.assigned_hours,
      Available: r.available_hours,
    })
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Optimization Analytics</h1>
          <p className="text-sm text-slate-500">
            Greedy vs CP-SAT solver benchmarking, resource workload distribution, and CSV export
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={async () => {
              await onRunOptimization({ algorithm: 'greedy' });
              await onRunOptimization({ algorithm: 'cpsat' });
            }}
            disabled={solving}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-60"
          >
            <Play className="h-4 w-4" />
            {solving ? 'Benchmarking...' : 'Benchmark Both'}
          </button>

          <a
            href={api.exportAnalyticsCsvUrl()}
            download="taskflow_analytics.csv"
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </a>
        </div>
      </div>

      {/* Greedy vs CP-SAT Summary Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {[
          { title: 'Greedy Heuristic Engine', run: greedy, badge: 'Heuristic' },
          { title: 'Google OR-Tools CP-SAT', run: cpsat, badge: 'Exact / Optimal' },
        ].map(({ title, run, badge }) => (
          <div key={title} className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-slate-900">{title}</h2>
              <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                {badge}
              </span>
            </div>
            {!run ? (
              <p className="mt-4 text-sm text-slate-400">No run recorded yet</p>
            ) : (
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div>
                  <div className="text-xs text-slate-500">Makespan</div>
                  <div className="font-bold text-slate-900">{run.makespan_hours}h</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Lateness</div>
                  <div className="font-bold text-slate-900">{run.total_lateness_hours}h</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">On-Time</div>
                  <div className="font-bold text-emerald-600">{run.on_time_percentage}%</div>
                </div>
                <div>
                  <div className="text-xs text-slate-500">Solve Time</div>
                  <div className="font-bold text-slate-900">{run.solve_time_ms} ms</div>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">
            Greedy vs CP-SAT Quality Comparison
          </h2>
          <p className="text-xs text-slate-500">Lateness, makespan, on-time %, and utilization</p>
          <div className="mt-4 h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={comparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="metric" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 12 }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Greedy" fill="#f59e0b" radius={[6, 6, 0, 0]} />
                <Bar dataKey="CP-SAT" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Resource Workload (Hours)</h2>
          <p className="text-xs text-slate-500">Assigned hours vs available shift capacity</p>
          <div className="mt-4 h-72">
            {workloadData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No workload data available
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={workloadData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Assigned" fill="#10b981" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Available" fill="#cbd5e1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Run History Table */}
      <div className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h2 className="text-sm font-semibold text-slate-800">Schedule Quality Metrics History</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-100 bg-slate-50 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Run</th>
                <th className="px-4 py-3">Algorithm</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Makespan</th>
                <th className="px-4 py-3">Lateness</th>
                <th className="px-4 py-3">Weighted Lateness</th>
                <th className="px-4 py-3">On-Time %</th>
                <th className="px-4 py-3">Utilization</th>
                <th className="px-4 py-3">Solve Time</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentRuns.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-mono text-xs font-bold">#{r.id}</td>
                  <td className="px-4 py-3 uppercase font-semibold text-slate-700">{r.algorithm}</td>
                  <td className="px-4 py-3">
                    <StatusBadge status={r.status} />
                  </td>
                  <td className="px-4 py-3">{r.makespan_hours}h</td>
                  <td className="px-4 py-3">{r.total_lateness_hours}h</td>
                  <td className="px-4 py-3">{r.weighted_lateness}</td>
                  <td className="px-4 py-3 font-semibold text-emerald-600">
                    {r.on_time_percentage}%
                  </td>
                  <td className="px-4 py-3">{r.resource_utilization}%</td>
                  <td className="px-4 py-3 text-slate-500">{r.solve_time_ms} ms</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
