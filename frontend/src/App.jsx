import React, { useState } from 'react';
import { Menu, RefreshCw, AlertCircle, X } from 'lucide-react';
import { Sidebar } from './components/Sidebar';
import { useTaskFlowData } from './hooks/useTaskFlowData';
import { OverviewPage } from './pages/OverviewPage';
import { SchedulePlannerPage } from './pages/SchedulePlannerPage';
import { TasksPage } from './pages/TasksPage';
import { ResourcesPage } from './pages/ResourcesPage';
import { WhatIfSimulatorPage } from './pages/WhatIfSimulatorPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  const [activePage, setActivePage] = useState('overview');
  const [mobileOpen, setMobileOpen] = useState(false);

  const {
    tasks,
    resources,
    runs,
    latestRun,
    analytics,
    loading,
    solving,
    error,
    setError,
    settings,
    updateSettings,
    refreshAll,
    runOptimization,
  } = useTaskFlowData();

  return (
    <div className="flex min-h-screen bg-slate-50">
      <Sidebar
        activePage={activePage}
        onSelect={setActivePage}
        mobileOpen={mobileOpen}
        onClose={() => setMobileOpen(false)}
      />

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top Bar */}
        <header className="flex h-16 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="text-sm font-medium text-slate-500">
              TaskFlow &middot;{' '}
              <span className="font-semibold capitalize text-slate-800">{activePage}</span>
            </span>
          </div>

          <button
            onClick={refreshAll}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
        </header>

        {/* Main Content */}
        <main className="flex-1 p-4 lg:p-8">
          {error && (
            <div className="mb-5 flex items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{error}</span>
              </div>
              <button onClick={() => setError(null)} className="rounded p-1 hover:bg-rose-100">
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          {loading && !tasks.length ? (
            <div className="flex h-64 items-center justify-center">
              <div className="text-center">
                <RefreshCw className="mx-auto h-7 w-7 animate-spin text-blue-600" />
                <p className="mt-2 text-sm text-slate-500">Loading TaskFlow workspace...</p>
              </div>
            </div>
          ) : (
            <>
              {activePage === 'overview' && (
                <OverviewPage
                  tasks={tasks}
                  latestRun={latestRun}
                  runs={runs}
                  analytics={analytics}
                  solving={solving}
                  onRunOptimization={runOptimization}
                />
              )}
              {activePage === 'planner' && (
                <SchedulePlannerPage
                  resources={resources}
                  latestRun={latestRun}
                  settings={settings}
                  solving={solving}
                  onRunOptimization={runOptimization}
                />
              )}
              {activePage === 'tasks' && <TasksPage tasks={tasks} onRefresh={refreshAll} />}
              {activePage === 'resources' && (
                <ResourcesPage
                  resources={resources}
                  latestRun={latestRun}
                  onRefresh={refreshAll}
                />
              )}
              {activePage === 'whatif' && (
                <WhatIfSimulatorPage
                  tasks={tasks}
                  resources={resources}
                  settings={settings}
                />
              )}
              {activePage === 'analytics' && (
                <AnalyticsPage
                  analytics={analytics}
                  solving={solving}
                  onRunOptimization={runOptimization}
                />
              )}
              {activePage === 'settings' && (
                <SettingsPage settings={settings} onUpdateSettings={updateSettings} />
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
