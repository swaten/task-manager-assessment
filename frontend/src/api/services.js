import api from './client'

// One place for every endpoint the SPA talks to (mirrors backend/routes/api.php).

export const authApi = {
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  me: (config) => api.get('/auth/me', config).then((r) => r.data),
  logout: () => api.post('/auth/logout'),
}

export const tasksApi = {
  /** params: status, priority, search, user_id, overdue, sort, direction, page, per_page */
  list: (params, config = {}) => api.get('/tasks', { params, ...config }).then((r) => r.data),
  summary: (config) => api.get('/tasks/summary', config).then((r) => r.data),
  get: (id, config) => api.get(`/tasks/${id}`, config).then((r) => r.data),
  create: (payload) => api.post('/tasks', payload).then((r) => r.data),
  update: (id, payload) => api.patch(`/tasks/${id}`, payload).then((r) => r.data),
  updateStatus: (id, status) => api.patch(`/tasks/${id}/status`, { status }).then((r) => r.data),
  remove: (id) => api.delete(`/tasks/${id}`),
}

export const aiApi = {
  parseTask: (text) => api.post('/ai/parse-task', { text }).then((r) => r.data),
}

export const adminApi = {
  users: (params, config = {}) => api.get('/admin/users', { params, ...config }).then((r) => r.data),
  userOptions: (config) => api.get('/admin/users/options', config).then((r) => r.data),
  updateRole: (id, role) => api.patch(`/admin/users/${id}/role`, { role }).then((r) => r.data),
  auditLogs: (params, config = {}) => api.get('/admin/audit-logs', { params, ...config }).then((r) => r.data),
}
