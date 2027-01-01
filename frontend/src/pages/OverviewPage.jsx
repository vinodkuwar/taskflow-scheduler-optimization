import React from 'react';
import {
  CheckCircle2,
  AlertTriangle,
  Clock,
  Layers,
  Activity,
  CalendarClock,
  Play,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { KpiCard } from '../components/KpiCard';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';

const PIE_COLORS = ['#10b981', '#f59e0b', '#3b82f6', '#ef4444'];

export function OverviewPage({
  tasks,
  latestRun,
  runs,
  analytics,
  solving,
  onRunOptimization,
}) {
  const kpis = latestRun?.kpis;
  const totalTasks = kpis?.total_tasks ?? tasks.length;
  const scheduledTasks = kpis?.scheduled_tasks ?? tasks.filter((t) => t.status === 'scheduled').length;
  const onTimePct = kpis?.on_time_percentage ?? 0;
  const overdueTasks = kpis?.overdue_count ?? 0;
  const utilization = kpis?.resource_utilization ?? 0;
  const totalLateness = kpis?.total_lateness_hours ?? 0;

  const completionData = [
    { name: 'On-Time', value: kpis?.on_time_count ?? 0 },
    { name: 'Overdue', value: kpis?.overdue_count ?? 0 },
    {
      name: 'Unscheduled',
      value: Math.max(0, totalTasks - scheduledTasks),
    },
  ].filter((d) => d.value > 0);

  const resourceChartData = (kpis?.resource_breakdown || []).map((r) => ({
    name: r.resource_id,
    fullName: r.resource_name,
    utilization: r.utilization_pct,
    assigned: r.assigned_hours,
    available: r.available_hours,
  }));

  const priorityData = analytics?.priority_distribution || [];
  const upcomingDeadlines = analytics?.upcoming_deadlines || [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Operations Overview</h1>
          <p className="text-sm text-slate-500">
            Real-time schedule health, resource capacity, and optimization performance
          </p>
        </div>
        <button
          onClick={() => onRunOptimization()}
          disabled={solving}
          className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 disabled:opacity-60"
        >
          <Play className="h-4 w-4" />
          {solving ? 'Optimizing...' : 'Run Optimization'}
        </button>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <KpiCard
          title="Total Tasks"
          value={totalTasks}
          subtitle={`${scheduledTasks} scheduled in active plan`}
          icon={Layers}
          accent="blue"
        />
        <KpiCard
          title="Scheduled Tasks"
          value={scheduledTasks}
          subtitle={latestRun ? `Engine: ${latestRun.algorithm.toUpperCase()} (${latestRun.status})` : 'No run yet'}
          icon={CalendarClock}
          accent="blue"
        />
        <KpiCard
          title="On-Time Completion"
          value={`${onTimePct}%`}
          subtitle={`${kpis?.on_time_count ?? 0} of ${scheduledTasks} on time`}
          icon={CheckCircle2}
          accent="green"
        />
        <KpiCard
          title="Overdue Tasks"
          value={overdueTasks}
          subtitle={overdueTasks === 0 ? 'All deadlines satisfied' : 'Exceeding target deadline'}
          icon={AlertTriangle}
          accent={overdueTasks > 0 ? 'orange' : 'green'}
        />
        <KpiCard
          title="Resource Utilization"
          value={`${utilization}%`}
          subtitle={`Makespan: ${kpis?.makespan_hours ?? 0}h`}
          icon={Activity}
          accent="blue"
        />
        <KpiCard
          title="Total Lateness Hours"
          value={`${totalLateness}h`}
          subtitle={`Weighted lateness: ${kpis?.weighted_lateness ?? 0}`}
          icon={Clock}
          accent={totalLateness > 0 ? 'orange' : 'green'}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Schedule Completion Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Schedule Completion</h2>
          <p className="text-xs text-slate-500">On-time vs overdue breakdown</p>
          <div className="mt-4 h-56">
            {completionData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No schedule data available
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={completionData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={78}
                    paddingAngle={4}
                  >
                    {completionData.map((entry, idx) => (
                      <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
          <div className="mt-2 flex flex-wrap justify-center gap-4 text-xs text-slate-600">
            {completionData.map((d, idx) => (
              <div key={d.name} className="flex items-center gap-1.5">
                <span
                  className="h-2.5 w-2.5 rounded-full"
                  style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                />
                <span>
                  {d.name}: <strong>{d.value}</strong>
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Resource Utilization Chart */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Resource Utilization (%)</h2>
          <p className="text-xs text-slate-500">Assigned vs available shift capacity</p>
          <div className="mt-4 h-64">
            {resourceChartData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No resource utilization data
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={resourceChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 12 }} />
                  <Tooltip
                    formatter={(val) => [`${val}%`, 'Utilization']}
                    labelFormatter={(label, payload) =>
                      payload?.[0]?.payload?.fullName || label
                    }
                  />
                  <Bar dataKey="utilization" fill="#2563eb" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Task Priority Distribution */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Task Priority Distribution</h2>
          <p className="text-xs text-slate-500">Task count by priority weight (P1–P5)</p>
          <div className="mt-4 h-64">
            {priorityData.length === 0 ? (
              <div className="flex h-full items-center justify-center text-sm text-slate-400">
                No tasks found
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={priorityData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="priority" tick={{ fontSize: 12 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#0ea5e9" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Upcoming Deadlines & Recent Optimization Activity */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Upcoming Deadlines</h2>
          <p className="mb-3 text-xs text-slate-500">Earliest target completion hours</p>
          {upcomingDeadlines.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No upcoming deadlines</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 text-xs uppercase text-slate-400">
                    <th className="py-2 pr-3">Task</th>
                    <th className="py-2 pr-3">Priority</th>
                    <th className="py-2 pr-3">Duration</th>
                    <th className="py-2 pr-3">Deadline</th>
                    <th className="py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {upcomingDeadlines.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-medium text-slate-800">
                        <span className="mr-1.5 font-mono text-xs text-slate-400">{t.id}</span>
                        {t.name}
                      </td>
                      <td className="py-2.5 pr-3">
                        <PriorityBadge priority={t.priority} />
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600">{t.duration_hours}h</td>
                      <td className="py-2.5 pr-3 font-medium text-slate-700">H{t.deadline_hour}</td>
                      <td className="py-2.5">
                        <StatusBadge status={t.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="text-sm font-semibold text-slate-800">Recent Optimization Activity</h2>
          <p className="mb-3 text-xs text-slate-500">Latest solver executions persisted in SQLite</p>
          {runs.length === 0 ? (
            <div className="py-8 text-center text-sm text-slate-400">No optimization runs yet</div>
          ) : (
            <div className="space-y-2.5">
              {runs.slice(0, 6).map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-700">
                        Run #{r.id}
                      </span>
                      <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[11px] font-semibold uppercase text-slate-700">
                        {r.algorithm}
                      </span>
                      <StatusBadge status={r.status} />
                    </div>
                    <div className="mt-1 text-xs text-slate-500">
                      Makespan {r.makespan_hours}h • Lateness {r.total_lateness_hours}h • On-time{' '}
                      {r.on_time_percentage}%
                    </div>
                  </div>
                  <div className="text-right text-xs text-slate-400">
                    <div>{r.solve_time_ms} ms</div>
                    <div>Util {r.resource_utilization}%</div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
