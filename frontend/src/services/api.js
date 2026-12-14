import axios from 'axios';

const TOKEN_KEY = 'itdesk_token';

const api = axios.create({ baseURL: '/api' });

export function setAuthToken(token) {
  if (token) {
    api.defaults.headers.common.Authorization = `Bearer ${token}`;
  } else {
    delete api.defaults.headers.common.Authorization;
  }
}

const savedToken = localStorage.getItem(TOKEN_KEY);
if (savedToken) setAuthToken(savedToken);

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && !window.location.pathname.startsWith('/login')) {
      localStorage.removeItem(TOKEN_KEY);
      window.location.href = '/login';
    }
    return Promise.reject(err);
  }
);

export function getErrorMessage(err) {
  return err?.response?.data?.error || 'Beklenmeyen bir hata oluştu. Lütfen tekrar deneyin.';
}

export const ticketsApi = {
  list: (params) => api.get('/tickets', { params }),
  get: (id) => api.get(`/tickets/${id}`),
  create: (data) => api.post('/tickets', data),
  update: (id, data) => api.put(`/tickets/${id}`, data),
  take: (id) => api.put(`/tickets/${id}/take`),
  assign: (id, assigned_to) => api.put(`/tickets/${id}/assign`, { assigned_to }),
  setStatus: (id, status) => api.put(`/tickets/${id}/status`, { status }),
  setPriority: (id, priority) => api.put(`/tickets/${id}/priority`, { priority }),
  resolutionResponse: (id, action) => api.put(`/tickets/${id}/resolution-response`, { action }),
  history: (id) => api.get(`/tickets/${id}/history`),
};

export const commentsApi = {
  list: (ticketId) => api.get(`/tickets/${ticketId}/comments`),
  add: (ticketId, data) => api.post(`/tickets/${ticketId}/comments`, data),
};

export const attachmentsApi = {
  list: (ticketId) => api.get(`/tickets/${ticketId}/attachments`),
  upload: (ticketId, file, commentId) => {
    const form = new FormData();
    form.append('file', file);
    if (commentId) form.append('comment_id', commentId);
    return api.post(`/tickets/${ticketId}/attachments`, form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

export async function downloadAttachment(ticketId, attachmentId, fileName) {
  const res = await api.get(`/tickets/${ticketId}/attachments/${attachmentId}/download`, { responseType: 'blob' });
  const url = window.URL.createObjectURL(new Blob([res.data]));
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

export const categoriesApi = {
  list: (all) => api.get('/categories', { params: all ? { all: 1 } : {} }),
  create: (name) => api.post('/categories', { name }),
  update: (id, data) => api.put(`/categories/${id}`, data),
  remove: (id) => api.delete(`/categories/${id}`),
};

export const departmentsApi = {
  list: () => api.get('/departments'),
  create: (name) => api.post('/departments', { name }),
  update: (id, name) => api.put(`/departments/${id}`, { name }),
  remove: (id) => api.delete(`/departments/${id}`),
};

export const usersApi = {
  list: (params) => api.get('/users', { params }),
  itStaff: () => api.get('/users/it-staff'),
  create: (data) => api.post('/users', data),
  update: (id, data) => api.put(`/users/${id}`, data),
  setStatus: (id, is_active) => api.put(`/users/${id}/status`, { is_active }),
  resetPassword: (id, newPassword) => api.put(`/users/${id}/reset-password`, { newPassword }),
};

export const notificationsApi = {
  list: () => api.get('/notifications'),
  markRead: (id) => api.put(`/notifications/${id}/read`),
  markAllRead: () => api.put('/notifications/read-all'),
};

export const dashboardApi = {
  admin: () => api.get('/dashboard/admin'),
  myWorkload: () => api.get('/dashboard/my-workload'),
};

export default api;
