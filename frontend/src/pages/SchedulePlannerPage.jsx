import React, { useMemo, useState } from 'react';
import { ZoomIn, ZoomOut, Play, AlertCircle, Link2, Flag } from 'lucide-react';
import { PriorityBadge, StatusBadge } from '../components/StatusBadge';

function getBarColor(assignment) {
  if (assignment.lateness_hours > 0) {
    return 'bg-amber-500 border-amber-600 text-white';
  }
  if (assignment.priority >= 5) {
    return 'bg-rose-600 border-rose-700 text-white';
  }
  if (assignment.priority === 4) {
    return 'bg-blue-600 border-blue-700 text-white';
  }
  if (assignment.priority === 3) {
    return 'bg-sky-600 border-sky-700 text-white';
  }
  return 'bg-emerald-600 border-emerald-700 text-white';
}

export function SchedulePlannerPage({
  resources,
  latestRun,
  settings,
  solving,
  onRunOptimization,
}) {
  const [zoom, setZoom] = useState(1.5); // px multiplier -> hourWidth = 24 * zoom
  const [algorithm, setAlgorithm] = useState(settings.algorithm || 'cpsat');
  const [hoveredTask, setHoveredTask] = useState(null);
  const [selectedTaskId, setSelectedTaskId] = useState(null);

  const assignments = latestRun?.assignments || [];
  const horizon = latestRun?.horizon_hours || settings.horizon_hours || 72;
  const hourWidth = Math.round(22 * zoom);
  const totalWidth = horizon * hourWidth;

  const grouped = useMemo(() => {
    const map = {};
    for (const r of resources) {
      map[r.id] = { resource: r, items: [] };
    }
    for (const a of assignments) {
      if (!map[a.resource_id]) {
        map[a.resource_id] = {
          resource: {
            id: a.resource_id,
            name: a.resource_name,
            shift_start_hour: 9,
            shift_end_hour: 17,
          },
          items: [],
        };
      }
      map[a.resource_id].items.push(a);
    }
    return Object.values(map);
  }, [resources, assignments]);

  const hours = useMemo(() => Array.from({ length: horizon + 1 }, (_, i) => i), [horizon]);

  const selectedAssignment = useMemo(
    () => assignments.find((a) => a.task_id === selectedTaskId) || null,
    [assignments, selectedTaskId]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Schedule Planner (Gantt)</h1>
          <p className="text-sm text-slate-500">
            Interactive resource timeline with shift windows, dependencies, and deadline markers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center rounded-lg border border-slate-200 bg-white p-1 shadow-sm">
            <button
              onClick={() => setZoom((z) => Math.max(0.75, +(z - 0.25).toFixed(2)))}
              className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
              title="Zoom out"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <span className="px-2 text-xs font-semibold text-slate-600">
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
              className="rounded p-1.5 text-slate-600 hover:bg-slate-100"
              title="Zoom in"
            >
              <ZoomIn className="h-4 w-4" />
            </button>
          </div>

          <select
            value={algorithm}
            onChange={(e) => setAlgorithm(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 shadow-sm"
          >
            <option value="cpsat">CP-SAT (Optimal)</option>
            <option value="greedy">Greedy (Heuristic)</option>
          </select>

          <button
            onClick={() => onRunOptimization({ algorithm })}
            disabled={solving}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700 disabled:opacity-60"
          >
            <Play className="h-4 w-4" />
            {solving ? 'Solving...' : 'Solve Schedule'}
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs text-slate-600 shadow-sm">
        <span className="font-semibold text-slate-700">Legend:</span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-rose-600" /> P5 Critical
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-blue-600" /> P4 High
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-sky-600" /> P3 Normal
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-emerald-600" /> P1–P2 Low
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-3 w-3 rounded bg-amber-500" /> Overdue / Late
        </span>
        <span className="flex items-center gap-1.5">
          <Flag className="h-3.5 w-3.5 text-rose-500" /> Task Deadline Marker
        </span>
      </div>

      {!latestRun ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <AlertCircle className="h-8 w-8 text-slate-400" />
          <p className="mt-2 text-sm font-medium text-slate-700">No active schedule run</p>
          <p className="text-xs text-slate-500">Click "Solve Schedule" to generate an optimized Gantt plan.</p>
        </div>
      ) : (
        <div className="relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="flex">
            {/* Fixed Left Resource Column */}
            <div className="w-56 shrink-0 border-r border-slate-200 bg-slate-50">
              <div className="flex h-12 items-center border-b border-slate-200 px-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Resource / Shift
              </div>
              {grouped.map(({ resource, items }) => (
                <div
                  key={resource.id}
                  className="flex h-20 flex-col justify-center border-b border-slate-100 px-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-blue-700">
                      {resource.id}
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {items.length} task{items.length === 1 ? '' : 's'}
                    </span>
                  </div>
                  <div className="truncate text-sm font-semibold text-slate-800">
                    {resource.name}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    {String(resource.shift_start_hour).padStart(2, '0')}:00–
                    {String(resource.shift_end_hour).padStart(2, '0')}:00
                  </div>
                </div>
              ))}
            </div>

            {/* Scrollable Timeline */}
            <div className="flex-1 overflow-x-auto">
              <div style={{ width: `${totalWidth}px` }} className="relative">
                {/* Hour Header */}
                <div className="flex h-12 border-b border-slate-200 bg-slate-50">
                  {hours.slice(0, horizon).map((h) => {
                    const isDayBoundary = h % 24 === 0;
                    const showLabel = h % 4 === 0;
                    return (
                      <div
                        key={h}
                        style={{ width: `${hourWidth}px` }}
                        className={`shrink-0 border-r text-[10px] ${
                          isDayBoundary
                            ? 'border-slate-300 bg-slate-100 font-bold text-slate-700'
                            : 'border-slate-100 text-slate-400'
                        } flex flex-col justify-between px-1 py-1`}
                      >
                        <span>{isDayBoundary ? `Day ${h / 24 + 1}` : ''}</span>
                        <span>{showLabel ? `H${h}` : ''}</span>
                      </div>
                    );
                  })}
                </div>

                {/* Resource Rows */}
                {grouped.map(({ resource, items }) => (
                  <div
                    key={resource.id}
                    className="relative h-20 border-b border-slate-100 bg-white"
                  >
                    {/* Vertical Hour Gridlines */}
                    <div className="pointer-events-none absolute inset-0 flex">
                      {hours.slice(0, horizon).map((h) => (
                        <div
                          key={h}
                          style={{ width: `${hourWidth}px` }}
                          className={`h-full shrink-0 border-r ${
                            h % 24 === 0 ? 'border-slate-200' : 'border-slate-100/70'
                          }`}
                        />
                      ))}
                    </div>

                    {/* Deadline Markers for tasks on this resource */}
                    {items.map((a) => (
                      <div
                        key={`dl-${a.task_id}`}
                        style={{ left: `${Math.min(a.deadline_hour, horizon) * hourWidth}px` }}
                        className="pointer-events-none absolute top-0 bottom-0 z-10 border-l-2 border-dashed border-rose-400/70"
                        title={`${a.task_id} deadline: H${a.deadline_hour}`}
                      >
                        <Flag className=" -ml-1.5 mt-0.5 h-3 w-3 text-rose-500" />
                      </div>
                    ))}

                    {/* Task Bars */}
                    {items.map((a) => {
                      const left = a.start_hour * hourWidth;
                      const width = Math.max(a.duration_hours * hourWidth - 2, 24);
                      const isRelated =
                        selectedAssignment &&
                        (selectedAssignment.task_id === a.task_id ||
                          selectedAssignment.dependencies.includes(a.task_id) ||
                          a.dependencies.includes(selectedAssignment.task_id));

                      return (
                        <button
                          key={a.task_id}
                          type="button"
                          onClick={() =>
                            setSelectedTaskId((prev) =>
                              prev === a.task_id ? null : a.task_id
                            )
                          }
                          onMouseEnter={() => setHoveredTask(a)}
                          onMouseLeave={() => setHoveredTask(null)}
                          style={{ left: `${left}px`, width: `${width}px` }}
                          className={`absolute top-4 z-20 flex h-12 flex-col justify-center rounded-lg border px-2 text-left shadow-sm transition-all ${getBarColor(
                            a
                          )} ${
                            isRelated
                              ? 'ring-2 ring-slate-900 ring-offset-1'
                              : selectedAssignment
                              ? 'opacity-50'
                              : 'hover:brightness-105'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1 text-[11px] font-bold leading-tight">
                            <span className="truncate">
                              {a.task_id}: {a.task_name}
                            </span>
                            {a.dependencies.length > 0 && (
                              <Link2 className="h-3 w-3 shrink-0 opacity-85" />
                            )}
                          </div>
                          <div className="truncate text-[10px] opacity-90">
                            H{a.start_hour}–H{a.end_hour} ({a.duration_hours}h)
                            {a.lateness_hours > 0 ? ` • +${a.lateness_hours}h late` : ''}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Hover / Selected Task Inspector */}
      {(hoveredTask || selectedAssignment) && (
        <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
          {(() => {
            const t = hoveredTask || selectedAssignment;
            return (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold text-blue-700">{t.task_id}</span>
                    <span className="text-sm font-bold text-slate-900">{t.task_name}</span>
                    <PriorityBadge priority={t.priority} />
                    <StatusBadge status={t.status} />
                  </div>
                  <div className="mt-1 flex flex-wrap gap-4 text-xs text-slate-600">
                    <span>
                      Resource: <strong>{t.resource_id}</strong> ({t.resource_name})
                    </span>
                    <span>
                      Window: <strong>H{t.start_hour} → H{t.end_hour}</strong> ({t.duration_hours}h)
                    </span>
                    <span>
                      Deadline: <strong>H{t.deadline_hour}</strong>
                    </span>
                    <span>
                      Lateness:{' '}
                      <strong className={t.lateness_hours > 0 ? 'text-amber-600' : 'text-emerald-600'}>
                        {t.lateness_hours}h
                      </strong>
                    </span>
                    <span>
                      Skills: <strong>{t.required_skills.join(', ') || 'None'}</strong>
                    </span>
                    <span>
                      Dependencies:{' '}
                      <strong>{t.dependencies.length ? t.dependencies.join(', ') : 'None'}</strong>
                    </span>
                  </div>
                </div>
                {selectedAssignment && (
                  <button
                    onClick={() => setSelectedTaskId(null)}
                    className="text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    Clear Selection
                  </button>
                )}
              </div>
            );
          })()}
        </div>
      )}
    </div>
  );
}
