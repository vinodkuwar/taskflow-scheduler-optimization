import React, { useState } from 'react';
import { FlaskConical, Plus, Trash2, Play, ArrowRight } from 'lucide-react';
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

export function WhatIfSimulatorPage({ tasks, resources, settings }) {
  const [algorithm, setAlgorithm] = useState(settings.algorithm || 'cpsat');
  const [hypotheticalTasks, setHypotheticalTasks] = useState([
    {
      name: 'Urgent Security Patch',
      duration_hours: 4,
      deadline_hour: 22,
      priority: 5,
      required_skills: 'backend',
      dependencies: '',
    },
  ]);
  const [taskOverrides, setTaskOverrides] = useState([]);
  const [resourceOverrides, setResourceOverrides] = useState([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(null);
  const [comparison, setComparison] = useState(null);

  const addHypothetical = () => {
    setHypotheticalTasks((prev) => [
      ...prev,
      {
        name: `Hypothetical Task ${prev.length + 1}`,
        duration_hours: 3,
        deadline_hour: 30,
        priority: 4,
        required_skills: 'backend',
        dependencies: '',
      },
    ]);
  };

  const addTaskOverride = () => {
    if (!tasks.length) return;
    const first = tasks[0];
    setTaskOverrides((prev) => [
      ...prev,
      { id: first.id, deadline_hour: first.deadline_hour },
    ]);
  };

  const addResourceOverride = () => {
    if (!resources.length) return;
    const first = resources[0];
    setResourceOverrides((prev) => [
      ...prev,
      {
        id: first.id,
        shift_start_hour: first.shift_start_hour,
        shift_end_hour: first.shift_end_hour,
        daily_capacity_hours: first.daily_capacity_hours,
      },
    ]);
  };

  const runSimulation = async () => {
    setRunning(true);
    setError(null);
    try {
      const payload = {
        algorithm,
        horizon_hours: settings.horizon_hours || 72,
        time_limit_seconds: settings.time_limit_seconds || 10,
        lateness_weight: settings.lateness_weight ?? 10,
        makespan_weight: settings.makespan_weight ?? 1,
        hypothetical_tasks: hypotheticalTasks.map((ht) => ({
          name: ht.name,
          duration_hours: Number(ht.duration_hours),
          deadline_hour: Number(ht.deadline_hour),
          priority: Number(ht.priority),
          required_skills: ht.required_skills
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          dependencies: ht.dependencies
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
        })),
        task_overrides: taskOverrides.map((ov) => ({
          id: ov.id,
          deadline_hour: Number(ov.deadline_hour),
        })),
        resource_overrides: resourceOverrides.map((rov) => ({
          id: rov.id,
          shift_start_hour: Number(rov.shift_start_hour),
          shift_end_hour: Number(rov.shift_end_hour),
          daily_capacity_hours: Number(rov.daily_capacity_hours),
        })),
      };
      const res = await api.whatIf(payload);
      setComparison(res);
    } catch (err) {
      setError(err.message || 'What-If simulation failed.');
    } finally {
      setRunning(false);
    }
  };

  const chartData = comparison
    ? [
        {
          metric: 'On-Time (%)',
          Baseline: comparison.baseline.on_time_percentage,
          Simulated: comparison.simulated.on_time_percentage,
        },
        {
          metric: 'Total Lateness (h)',
          Baseline: comparison.baseline.total_lateness_hours,
          Simulated: comparison.simulated.total_lateness_hours,
        },
        {
          metric: 'Makespan (h)',
          Baseline: comparison.baseline.makespan_hours,
          Simulated: comparison.simulated.makespan_hours,
        },
        {
          metric: 'Utilization (%)',
          Baseline: comparison.baseline.resource_utilization,
          Simulated: comparison.simulated.resource_utilization,
        },
      ]
    : [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">What-If Simulator</h1>
          <p className="text-sm text-slate-500">
            Test hypothetical tasks, deadline shifts, and capacity changes in isolation without altering production data
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <select
            value={algorithm}
            onChange={(e) => setAlgorithm(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm"
          >
            <option value="cpsat">CP-SAT</option>
            <option value="greedy">Greedy</option>
          </select>
          <button
            onClick={runSimulation}
            disabled={running}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
          >
            <Play className="h-4 w-4" />
            {running ? 'Simulating...' : 'Run Simulation'}
          </button>
        </div>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* Scenario Builders */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Hypothetical Tasks */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">Hypothetical Tasks</h2>
            <button
              onClick={addHypothetical}
              className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>
          <div className="mt-3 space-y-3">
            {hypotheticalTasks.map((ht, idx) => (
              <div key={idx} className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <input
                    value={ht.name}
                    onChange={(e) => {
                      const next = [...hypotheticalTasks];
                      next[idx].name = e.target.value;
                      setHypotheticalTasks(next);
                    }}
                    className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium"
                    placeholder="Task name"
                  />
                  <button
                    onClick={() =>
                      setHypotheticalTasks((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <label>
                    <span className="text-slate-500">Dur (h)</span>
                    <input
                      type="number"
                      min={1}
                      max={24}
                      value={ht.duration_hours}
                      onChange={(e) => {
                        const next = [...hypotheticalTasks];
                        next[idx].duration_hours = e.target.value;
                        setHypotheticalTasks(next);
                      }}
                      className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-1"
                    />
                  </label>
                  <label>
                    <span className="text-slate-500">Deadline</span>
                    <input
                      type="number"
                      min={1}
                      max={720}
                      value={ht.deadline_hour}
                      onChange={(e) => {
                        const next = [...hypotheticalTasks];
                        next[idx].deadline_hour = e.target.value;
                        setHypotheticalTasks(next);
                      }}
                      className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-1"
                    />
                  </label>
                  <label>
                    <span className="text-slate-500">Priority</span>
                    <input
                      type="number"
                      min={1}
                      max={5}
                      value={ht.priority}
                      onChange={(e) => {
                        const next = [...hypotheticalTasks];
                        next[idx].priority = e.target.value;
                        setHypotheticalTasks(next);
                      }}
                      className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-1"
                    />
                  </label>
                </div>
                <input
                  value={ht.required_skills}
                  onChange={(e) => {
                    const next = [...hypotheticalTasks];
                    next[idx].required_skills = e.target.value;
                    setHypotheticalTasks(next);
                  }}
                  placeholder="Skills (e.g. backend, qa)"
                  className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Task Deadline Overrides */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">Task Deadline Overrides</h2>
            <button
              onClick={addTaskOverride}
              className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>
          <div className="mt-3 space-y-2.5">
            {taskOverrides.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No deadline overrides added
              </p>
            ) : (
              taskOverrides.map((ov, idx) => (
                <div
                  key={idx}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
                >
                  <select
                    value={ov.id}
                    onChange={(e) => {
                      const next = [...taskOverrides];
                      next[idx].id = e.target.value;
                      setTaskOverrides(next);
                    }}
                    className="flex-1 rounded border border-slate-200 bg-white px-2 py-1"
                  >
                    {tasks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.id}: {t.name}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={720}
                    value={ov.deadline_hour}
                    onChange={(e) => {
                      const next = [...taskOverrides];
                      next[idx].deadline_hour = e.target.value;
                      setTaskOverrides(next);
                    }}
                    className="w-20 rounded border border-slate-200 bg-white px-2 py-1"
                    title="New deadline hour"
                  />
                  <button
                    onClick={() =>
                      setTaskOverrides((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-slate-400 hover:text-rose-600"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Resource Shift & Capacity Overrides */}
        <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">Resource Capacity &amp; Shifts</h2>
            <button
              onClick={addResourceOverride}
              className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
            >
              <Plus className="h-3.5 w-3.5" /> Add
            </button>
          </div>
          <div className="mt-3 space-y-2.5">
            {resourceOverrides.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-400">
                No resource overrides added
              </p>
            ) : (
              resourceOverrides.map((rov, idx) => (
                <div
                  key={idx}
                  className="space-y-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <select
                      value={rov.id}
                      onChange={(e) => {
                        const next = [...resourceOverrides];
                        next[idx].id = e.target.value;
                        setResourceOverrides(next);
                      }}
                      className="flex-1 rounded border border-slate-200 bg-white px-2 py-1"
                    >
                      {resources.map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.id}: {r.name}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={() =>
                        setResourceOverrides((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <label>
                      <span className="text-slate-500">Start</span>
                      <input
                        type="number"
                        min={0}
                        max={23}
                        value={rov.shift_start_hour}
                        onChange={(e) => {
                          const next = [...resourceOverrides];
                          next[idx].shift_start_hour = e.target.value;
                          setResourceOverrides(next);
                        }}
                        className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-1"
                      />
                    </label>
                    <label>
                      <span className="text-slate-500">End</span>
                      <input
                        type="number"
                        min={1}
                        max={24}
                        value={rov.shift_end_hour}
                        onChange={(e) => {
                          const next = [...resourceOverrides];
                          next[idx].shift_end_hour = e.target.value;
                          setResourceOverrides(next);
                        }}
                        className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-1"
                      />
                    </label>
                    <label>
                      <span className="text-slate-500">Cap (h)</span>
                      <input
                        type="number"
                        min={1}
                        max={24}
                        value={rov.daily_capacity_hours}
                        onChange={(e) => {
                          const next = [...resourceOverrides];
                          next[idx].daily_capacity_hours = e.target.value;
                          setResourceOverrides(next);
                        }}
                        className="mt-0.5 w-full rounded border border-slate-200 bg-white px-2 py-1"
                      />
                    </label>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Results Comparison */}
      {!comparison ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center">
          <FlaskConical className="h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-700">
            Configure your scenario above and click &ldquo;Run Simulation&rdquo;
          </p>
          <p className="text-xs text-slate-500">
            Before/after comparisons will appear here without modifying your saved schedule.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                label: 'On-Time Percentage',
                before: `${comparison.baseline.on_time_percentage}%`,
                after: `${comparison.simulated.on_time_percentage}%`,
                delta: `${comparison.delta.on_time_percentage_delta >= 0 ? '+' : ''}${
                  comparison.delta.on_time_percentage_delta
                }%`,
                good: comparison.delta.on_time_percentage_delta >= 0,
              },
              {
                label: 'Total Lateness',
                before: `${comparison.baseline.total_lateness_hours}h`,
                after: `${comparison.simulated.total_lateness_hours}h`,
                delta: `${comparison.delta.total_lateness_hours_delta >= 0 ? '+' : ''}${
                  comparison.delta.total_lateness_hours_delta
                }h`,
                good: comparison.delta.total_lateness_hours_delta <= 0,
              },
              {
                label: 'Makespan',
                before: `${comparison.baseline.makespan_hours}h`,
                after: `${comparison.simulated.makespan_hours}h`,
                delta: `${comparison.delta.makespan_hours_delta >= 0 ? '+' : ''}${
                  comparison.delta.makespan_hours_delta
                }h`,
                good: comparison.delta.makespan_hours_delta <= 0,
              },
              {
                label: 'Resource Utilization',
                before: `${comparison.baseline.resource_utilization}%`,
                after: `${comparison.simulated.resource_utilization}%`,
                delta: `${comparison.delta.resource_utilization_delta >= 0 ? '+' : ''}${
                  comparison.delta.resource_utilization_delta
                }%`,
                good: true,
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="text-xs font-semibold uppercase text-slate-500">{card.label}</div>
                <div className="mt-2 flex items-center gap-2 text-lg font-bold text-slate-900">
                  <span className="text-slate-400">{card.before}</span>
                  <ArrowRight className="h-4 w-4 text-slate-400" />
                  <span>{card.after}</span>
                </div>
                <div
                  className={`mt-1 text-xs font-semibold ${
                    card.good ? 'text-emerald-600' : 'text-amber-600'
                  }`}
                >
                  Delta: {card.delta}
                </div>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-sm font-semibold text-slate-800">Before vs After Comparison</h2>
            <div className="mt-4 h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="metric" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="Baseline" fill="#94a3b8" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="Simulated" fill="#2563eb" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
