import React, { useMemo, useState } from 'react';
import { Plus, Pencil, Trash2, Upload, X } from 'lucide-react';
import { api } from '../services/api';

const EMPTY_RES = {
  id: '',
  name: '',
  skills: 'backend',
  shift_start_hour: 9,
  shift_end_hour: 17,
  daily_capacity_hours: 8,
};

export function ResourcesPage({ resources, latestRun, onRefresh }) {
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_RES);
  const [saving, setSaving] = useState(false);
  const [localError, setLocalError] = useState(null);

  const utilMap = useMemo(() => {
    const m = {};
    for (const item of latestRun?.kpis?.resource_breakdown || []) {
      m[item.resource_id] = item;
    }
    return m;
  }, [latestRun]);

  const tasksByResource = useMemo(() => {
    const m = {};
    for (const a of latestRun?.assignments || []) {
      if (!m[a.resource_id]) m[a.resource_id] = [];
      m[a.resource_id].push(a);
    }
    return m;
  }, [latestRun]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_RES);
    setLocalError(null);
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditingId(r.id);
    setForm({
      id: r.id,
      name: r.name,
      skills: (r.skills || []).join(', '),
      shift_start_hour: r.shift_start_hour,
      shift_end_hour: r.shift_end_hour,
      daily_capacity_hours: r.daily_capacity_hours,
    });
    setLocalError(null);
    setModalOpen(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setLocalError(null);
    try {
      const payload = {
        name: form.name.trim(),
        skills: form.skills
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        shift_start_hour: Number(form.shift_start_hour),
        shift_end_hour: Number(form.shift_end_hour),
        daily_capacity_hours: Number(form.daily_capacity_hours),
      };
      if (editingId) {
        await api.updateResource(editingId, payload);
      } else {
        if (form.id.trim()) payload.id = form.id.trim();
        await api.createResource(payload);
      }
      setModalOpen(false);
      await onRefresh();
    } catch (err) {
      setLocalError(err.message || 'Failed to save resource.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await api.deleteResource(id);
      await onRefresh();
    } catch (err) {
      setLocalError(err.message || 'Failed to delete resource.');
    }
  };

  const handleImportCsv = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      await api.importResourcesCsv(file);
      await onRefresh();
    } catch (err) {
      setLocalError(err.message || 'CSV import failed.');
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Resource Management</h1>
          <p className="text-sm text-slate-500">
            Manage engineering capacity, skill matrices, working shifts, and assigned workloads
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 shadow-sm hover:bg-slate-50">
            <Upload className="h-4 w-4" />
            Import CSV
            <input type="file" accept=".csv" className="hidden" onChange={handleImportCsv} />
          </label>
          <button
            onClick={openCreate}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            New Resource
          </button>
        </div>
      </div>

      {localError && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {localError}
        </div>
      )}

      {resources.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white py-12 text-center text-sm text-slate-500">
          No resources configured. Add a resource or import resources.csv.
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {resources.map((r) => {
            const util = utilMap[r.id];
            const pct = util?.utilization_pct ?? 0;
            const assignedTasks = tasksByResource[r.id] || [];
            return (
              <div
                key={r.id}
                className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-blue-700">{r.id}</span>
                      <h3 className="text-base font-bold text-slate-900">{r.name}</h3>
                    </div>
                    <p className="mt-1 text-xs text-slate-500">
                      Shift: {String(r.shift_start_hour).padStart(2, '0')}:00–
                      {String(r.shift_end_hour).padStart(2, '0')}:00 • Daily Cap:{' '}
                      {r.daily_capacity_hours}h
                    </p>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => openEdit(r)}
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-blue-600"
                      title="Edit resource"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      onClick={() => handleDelete(r.id)}
                      className="rounded p-1.5 text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                      title="Delete resource"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {(r.skills || []).map((s) => (
                    <span
                      key={s}
                      className="rounded-md bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-700"
                    >
                      {s}
                    </span>
                  ))}
                </div>

                {/* Utilization Bar */}
                <div className="mt-4">
                  <div className="flex justify-between text-xs font-medium text-slate-600">
                    <span>Utilization</span>
                    <span>
                      {pct}% ({util?.assigned_hours ?? 0}h / {util?.available_hours ?? 0}h)
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full ${
                        pct > 85 ? 'bg-amber-500' : 'bg-blue-600'
                      }`}
                      style={{ width: `${Math.min(100, pct)}%` }}
                    />
                  </div>
                </div>

                {/* Assigned Tasks */}
                <div className="mt-4 border-t border-slate-100 pt-3">
                  <div className="text-xs font-semibold text-slate-500">
                    Assigned Tasks ({assignedTasks.length})
                  </div>
                  {assignedTasks.length === 0 ? (
                    <p className="mt-1 text-xs text-slate-400">No tasks assigned in active schedule</p>
                  ) : (
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      {assignedTasks.map((a) => (
                        <span
                          key={a.task_id}
                          className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs text-slate-700"
                        >
                          <strong>{a.task_id}</strong> (H{a.start_hour}–H{a.end_hour})
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-lg font-bold text-slate-900">
                {editingId ? `Edit Resource ${editingId}` : 'Add Resource'}
              </h2>
              <button
                onClick={() => setModalOpen(false)}
                className="rounded p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-4">
              {!editingId && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600">
                    Resource ID (optional)
                  </label>
                  <input
                    value={form.id}
                    onChange={(e) => setForm({ ...form, id: e.target.value })}
                    placeholder="e.g. R5"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600">Name</label>
                <input
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600">
                  Skills (comma-separated)
                </label>
                <input
                  value={form.skills}
                  onChange={(e) => setForm({ ...form, skills: e.target.value })}
                  placeholder="backend, qa, devops"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Shift Start</label>
                  <input
                    type="number"
                    min={0}
                    max={23}
                    required
                    value={form.shift_start_hour}
                    onChange={(e) => setForm({ ...form, shift_start_hour: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Shift End</label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    required
                    value={form.shift_end_hour}
                    onChange={(e) => setForm({ ...form, shift_end_hour: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600">Daily Cap (h)</label>
                  <input
                    type="number"
                    min={1}
                    max={24}
                    required
                    value={form.daily_capacity_hours}
                    onChange={(e) => setForm({ ...form, daily_capacity_hours: e.target.value })}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving ? 'Saving...' : editingId ? 'Save Changes' : 'Add Resource'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
