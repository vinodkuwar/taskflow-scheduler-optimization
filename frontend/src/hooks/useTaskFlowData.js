import { useCallback, useEffect, useState } from 'react';
import { api } from '../services/api';

const DEFAULT_SETTINGS = {
  algorithm: 'cpsat',
  horizon_hours: 72,
  time_limit_seconds: 10,
  lateness_weight: 10,
  makespan_weight: 1,
};

export function useTaskFlowData() {
  const [tasks, setTasks] = useState([]);
  const [resources, setResources] = useState([]);
  const [runs, setRuns] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [solving, setSolving] = useState(false);
  const [error, setError] = useState(null);
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('taskflow_settings');
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });

  const updateSettings = useCallback((next) => {
    setSettings((prev) => {
      const merged = { ...prev, ...next };
      try {
        localStorage.setItem('taskflow_settings', JSON.stringify(merged));
      } catch {
        // ignore storage errors
      }
      return merged;
    });
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [t, r, rn, an] = await Promise.all([
        api.getTasks(),
        api.getResources(),
        api.getRuns(20),
        api.getAnalytics(),
      ]);
      setTasks(t);
      setResources(r);
      setRuns(rn);
      setAnalytics(an);
    } catch (err) {
      setError(err.message || 'Failed to load TaskFlow data from backend.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const runOptimization = useCallback(
    async (overrideSettings = {}) => {
      setSolving(true);
      setError(null);
      try {
        const payload = { ...settings, ...overrideSettings };
        const result = await api.solve(payload);
        await refreshAll();
        return result;
      } catch (err) {
        setError(err.message || 'Optimization failed.');
        throw err;
      } finally {
        setSolving(false);
      }
    },
    [settings, refreshAll]
  );

  const latestRun = runs.length > 0 ? runs[0] : null;

  return {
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
  };
}
