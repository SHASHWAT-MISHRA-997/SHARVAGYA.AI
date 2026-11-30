import axios from 'axios';
import { clearSession, getToken } from '@/lib/session';

function normalizeApiUrl(url: string) {
  return url.trim().replace(/\/+$/, '');
}

/**
 * The API is served from the same origin under /api/v1 (nginx routes it),
 * so the default is a relative path that works on any domain. Only the
 * Next.js dev server (port 3000) talks to the backend port directly.
 */
function resolveApiUrl(): string {
  const configured = process.env.NEXT_PUBLIC_API_URL;
  if (typeof window !== 'undefined' && window.location.port === '3000' && (!configured || configured.startsWith('/'))) {
    return `${window.location.protocol}//${window.location.hostname}:8000/api/v1`;
  }
  return normalizeApiUrl(configured || '/api/v1');
}

const api = axios.create({
  baseURL: resolveApiUrl(),
  headers: { 'Content-Type': 'application/json' },
  timeout: 20000,
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

const AUTH_ENDPOINTS = ['/auth/login', '/auth/register', '/auth/google', '/auth/forgot-password', '/auth/reset-password'];
const AUTH_PAGES = ['/login', '/register', '/forgot-password', '/reset-password'];

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const status = err.response?.status;
    const detail = err.response?.data?.detail;
    const requestUrl = String(err.config?.url || '');
    const isAuthRequest = AUTH_ENDPOINTS.some((path) => requestUrl.includes(path));
    const sessionInvalid = status === 401 || (status === 403 && typeof detail === 'string' && detail.toLowerCase().includes('disabled'));

    if (typeof window !== 'undefined' && sessionInvalid && !isAuthRequest) {
      clearSession();
      if (!AUTH_PAGES.some((page) => window.location.pathname.startsWith(page))) {
        const next = encodeURIComponent(window.location.pathname);
        window.location.replace(`/login?next=${next}`);
      }
    }

    return Promise.reject(err);
  }
);

// Auth
export const authAPI = {
  register: (data: { email: string; username: string; password: string; org_name: string; full_name?: string }) =>
    api.post('/auth/register', data),
  login: (data: { email: string; password: string }) => api.post('/auth/login', data),
  loginWithGoogle: (data: { credential: string }) => api.post('/auth/google', data),
  forgotPassword: (data: { email: string }) => api.post('/auth/forgot-password', data),
  resetPassword: (data: { token: string; new_password: string }) => api.post('/auth/reset-password', data),
  me: () => api.get('/auth/me'),
};

// Dashboard
export const dashboardAPI = {
  getStats: () => api.get('/dashboard'),
};

// Events
export const eventsAPI = {
  list: (params?: any) => api.get('/events', { params }),
  get: (id: string) => api.get(`/events/${id}`),
  create: (data: any) => api.post('/events', data),
  liveSync: (data?: { force?: boolean }) => api.post('/events/live-sync', data || {}),
};

// Risk Scores
export const riskAPI = {
  list: (params?: any) => api.get('/risk-score', { params }),
  compute: (data?: any) => api.post('/risk-score/compute', data || {}),
  trends: (days?: number) => api.get('/risk-score/trends', { params: { days: days || 30 } }),
};

// Alerts
export const alertsAPI = {
  list: (params?: any) => api.get('/alerts', { params }),
  acknowledge: (id: string) => api.post(`/alerts/${id}/ack`),
  resolve: (id: string) => api.post(`/alerts/${id}/resolve`),
  dismiss: (id: string) => api.post(`/alerts/${id}/dismiss`),
  clearAll: () => api.delete('/alerts/clear'),
};

export const watchlistsAPI = {
  list: () => api.get('/watchlists'),
  create: (data: any) => api.post('/watchlists', data),
  remove: (id: string) => api.delete(`/watchlists/${id}`),
};

export const organizationsAPI = {
  resetThresholds: () => api.post('/organizations/reset-thresholds'),
  clearThresholds: () => api.post('/organizations/clear-thresholds'),
  clearAllData: () => api.post('/organizations/clear-all-data'),
};

export const developerAPI = {
  listUsers: () => api.get('/developer/users'),
  releaseUser: (userId: string) => api.post(`/developer/users/${userId}/release`),
  releaseAllUsers: () => api.post('/developer/users/release-all'),
  clearReleasedUsers: () => api.delete('/developer/users/released'),
};

export const intelAPI = {
  countries: () => api.get('/intel/countries'),
  country: (name: string) => api.get(`/intel/countries/${encodeURIComponent(name)}`),
  briefing: (language: string) => api.get('/intel/briefing', { params: { language }, timeout: 90000 }),
  briefingSubscription: () => api.get('/intel/briefing/subscription'),
  factCheck: (q: string, language?: string) => api.get('/intel/factcheck', { params: { q, ...(language ? { language } : {}) } }),
  setBriefingSubscription: (enabled: boolean, language: string) =>
    api.put('/intel/briefing/subscription', { enabled, language }),
};

export const telegramAPI = {
  state: () => api.get('/telegram/link'),
  start: () => api.post('/telegram/link'),
  update: (enabled: boolean, min_priority: string) => api.put('/telegram/link', { enabled, min_priority }),
  disconnect: () => api.delete('/telegram/link'),
};

export const assistantAPI = {
  // Local AI models can take a while on CPU; allow up to 2 minutes per reply.
  chat: (data: { message: string; client_now_iso?: string; client_tz_offset_minutes?: number; language?: string }) =>
    api.post('/chat', data, { timeout: 120000 }),
  history: () => api.get('/chat/history'),
  clearHistory: () => api.delete('/chat/history'),
  memory: () => api.get('/chat/memory'),
  deleteMemory: (id: string) => api.delete(`/chat/memory/${encodeURIComponent(id)}`),
  clearMemory: () => api.delete('/chat/memory'),
};

export default api;
