const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

async function request(path, options = {}) {
  const url = `${API_BASE}${path}`;
  const isFormData = options.body instanceof FormData;
  const headers = isFormData
    ? { ...(options.headers || {}) }
    : { 'Content-Type': 'application/json', ...(options.headers || {}) };

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      if (data?.detail) {
        message = typeof data.detail === 'string' ? data.detail : JSON.stringify(data.detail);
      }
    } catch {
      // ignore json parse failure
    }
    throw new Error(message);
  }
  const contentType = res.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    return res.json();
  }
  return res.text();
}

export const api = {
  health: () => request('/api/health'),
  getTasks: () => request('/api/tasks'),
  createTask: (payload) => request('/api/tasks', { method: 'POST', body: JSON.stringify(payload) }),
  updateTask: (id, payload) =>
    request(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteTask: (id) =>
    request(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  getResources: () => request('/api/resources'),
  createResource: (payload) =>
    request('/api/resources', { method: 'POST', body: JSON.stringify(payload) }),
  updateResource: (id, payload) =>
    request(`/api/resources/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteResource: (id) =>
    request(`/api/resources/${encodeURIComponent(id)}`, { method: 'DELETE' }),

  solve: (payload) => request('/api/solve', { method: 'POST', body: JSON.stringify(payload) }),
  whatIf: (payload) => request('/api/whatif', { method: 'POST', body: JSON.stringify(payload) }),
  getRuns: (limit = 20) => request(`/api/runs?limit=${limit}`),
  getAnalytics: () => request('/api/analytics'),
  exportAnalyticsCsvUrl: () => `${API_BASE}/api/export/analytics.csv`,

  importTasksCsv: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return request('/api/import/tasks', { method: 'POST', body: fd });
  },
  importResourcesCsv: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    return request('/api/import/resources', { method: 'POST', body: fd });
  },
};
