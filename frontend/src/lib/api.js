import axios from 'axios';

const TOKEN_KEY = 'halika_admin_token';

function getRequestPath(config) {
  return (config?.url || '').split('?')[0].replace(/\/+$/, '') || '/';
}

function isLoginRequest(config) {
  return getRequestPath(config).endsWith('/auth/login');
}

function requiresAdminAuth(config) {
  const path = getRequestPath(config);
  const method = (config?.method || 'get').toLowerCase();

  if (path.endsWith('/auth/me') || path.includes('/admin/') || path.endsWith('/admin')) return true;
  if (path.endsWith('/chat/logs') || path.endsWith('/analytics/summary')) return true;
  return path.includes('/products') && method !== 'get';
}

function indicatesInactiveAccount(data) {
  const code = String(data?.code || '').toUpperCase();
  if (['ADMIN_INACTIVE', 'ACCOUNT_INACTIVE'].includes(code)) return true;

  const message = String(data?.message || data?.error || '');
  return /\b(?:akun|admin)\b.{0,50}\b(?:tidak aktif|nonaktif|dinonaktifkan|inactive|disabled)\b/i.test(message) || /\b(?:inactive|disabled)\b.{0,50}\b(?:account|akun|admin)\b/i.test(message);
}

function expireSession() {
  tokenStorage.clear();
  window.dispatchEvent(new Event('auth:expired'));
}

export const tokenStorage = {
  get: () => {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  },
  set: (token) => {
    try {
      localStorage.setItem(TOKEN_KEY, token);
    } catch {
      /* storage tidak tersedia */
    }
  },
  clear: () => {
    try {
      localStorage.removeItem(TOKEN_KEY);
    } catch {
      /* storage tidak tersedia */
    }
  },
};

/** Satu instance Axios untuk seluruh networking calls ke backend. */
const api = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api/v1',
  // Server free tier bisa "tidur" dan butuh waktu untuk bangun
  timeout: 30000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = tokenStorage.get();
  if (token && !isLoginRequest(config)) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const config = error.config;

    if (status === 401 && !isLoginRequest(config)) {
      expireSession();
    } else if (status === 403 && !isLoginRequest(config) && tokenStorage.get() && requiresAdminAuth(config) && indicatesInactiveAccount(error.response?.data)) {
      expireSession();
    }
    return Promise.reject(error);
  },
);

/** Ubah error Axios menjadi pesan yang mudah dipahami pengguna. */
export function getErrorMessage(error, fallback = 'Terjadi kesalahan. Silakan coba lagi.') {
  if (axios.isCancel?.(error)) return '';
  if (error?.code === 'ECONNABORTED') return 'Server terlalu lama merespons. Coba lagi beberapa saat.';
  if (!error?.response) return 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda lalu coba lagi.';
  return error.response.data?.message || fallback;
}

/** Ambil error per-field dari validasi Joi backend: { price: 'Harga ...' } */
export function getFieldErrors(error) {
  const list = error?.response?.data?.errors || [];
  return Object.fromEntries(list.map((e) => [e.field, e.message]));
}

// ---- Endpoint wrappers ----
export const productApi = {
  // Keep page components independent from the transport envelope while retaining
  // the pagination shape used by the catalog UI.
  list: (params, config) =>
    api.get('/products', { params, ...config }).then((r) => ({
      data: r.data.data.items,
      meta: r.data.data.pagination,
    })),
  filters: () => api.get('/products/filters').then((r) => r.data.data),
  detail: (slug) => api.get(`/products/${slug}`).then((r) => r.data.data),
  adminList: (params) => api.get('/admin/products', { params }).then((r) => r.data),
  create: (payload) => api.post('/products', payload).then((r) => r.data),
  update: (id, payload) => api.put(`/products/${id}`, payload).then((r) => r.data),
  remove: (id) => api.delete(`/products/${id}`).then((r) => r.data),
  updateStock: (id, variantId, stock) => api.patch(`/products/${id}/variants/${variantId}/stock`, { stock }).then((r) => r.data),
};

export const authApi = {
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data.data),
  me: () => api.get('/auth/me').then((r) => r.data.data),
};

export const chatApi = {
  createSession: () => api.post('/chat/sessions').then((r) => r.data.data),

  send: (payload) => api.post('/chat', payload).then((r) => r.data.data),

  logs: (params) =>
    api.get('/chat/logs', { params }).then((r) => ({
      data: r.data.data.items,
      meta: r.data.data.pagination,
    })),
};

export const analyticsApi = {
  summary: (params) => api.get('/analytics/summary', { params }).then((r) => r.data.data),
};

export default api;
