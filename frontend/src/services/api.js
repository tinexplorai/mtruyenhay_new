import axios from 'axios';

const API = axios.create({
  baseURL: '/api',
  timeout: 30000,
});

// Request interceptor - add auth token
API.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor - handle errors
API.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      // Don't auto-redirect on /auth/me — let AuthContext handle it
      const isMeRequest = error.config?.url?.includes('/auth/me');
      if (!isMeRequest) {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        // Only redirect if not already on login page
        if (!window.location.pathname.startsWith('/dang-nhap')) {
          window.location.href = '/dang-nhap';
        }
      }
    }
    return Promise.reject(error);
  }
);

// Auth API
export const authAPI = {
  register: (data) => API.post('/auth/register', data),
  login: (data) => API.post('/auth/login', data),
  getMe: () => API.get('/auth/me'),
};

// Stories API
export const storiesAPI = {
  getAll: (params) => API.get('/stories', { params }),
  getFeatured: () => API.get('/stories/featured'),
  getRecentlyUpdated: (limit) => API.get('/stories/recently-updated', { params: { limit } }),
  getByTag: (tag, limit) => API.get(`/stories/by-tag/${tag}`, { params: { limit } }),
  getByCategory: (category, limit) => API.get('/stories', { params: { category, limit, sort: 'views' } }),
  getTop: () => API.get('/stories/top'),
  getCompleted: (limit) => API.get('/stories/completed', { params: { limit } }),
  getBySlug: (slug) => API.get(`/stories/${slug}`),
  create: (data) => API.post('/stories', data),
  update: (slug, data) => API.put(`/stories/${slug}`, data),
  delete: (slug) => API.delete(`/stories/${slug}`),
  search: (params) => API.get('/stories', { params }), // For story search
};

// Chapters API
export const chaptersAPI = {
  getByStory: (storySlug) => API.get(`/stories/${storySlug}/chapters`),
  getChapter: (storySlug, chapterSlug) => API.get(`/stories/${storySlug}/chapters/${chapterSlug}`),
  create: (storySlug, data) => API.post(`/stories/${storySlug}/chapters`, data),
  update: (storySlug, chapterSlug, data) => API.put(`/stories/${storySlug}/chapters/${chapterSlug}`, data),
  delete: (storySlug, chapterSlug) => API.delete(`/stories/${storySlug}/chapters/${chapterSlug}`),
};

// Categories API
export const categoriesAPI = {
  getAll: () => API.get('/categories'),
  getBySlug: (slug) => API.get(`/categories/${slug}`),
  create: (data) => API.post('/categories', data),
};

// User API
export const userAPI = {
  getProfile: () => API.get('/auth/me'),
  updateProfile: (data) => API.put('/user/profile', data),
  uploadAvatar: (formData) => API.post('/user/avatar', formData, { headers: { 'Content-Type': 'multipart/form-data' } }),
  removeAvatar: () => API.delete('/user/avatar'),
  getFollows: (params) => API.get('/user/follows', { params }),
  follow: (storyId) => API.post(`/user/follows/${storyId}`),
  unfollow: (storyId) => API.delete(`/user/follows/${storyId}`),
  getHistory: (params) => API.get('/user/history', { params }),
  addHistory: (data) => API.post('/user/history', data),
  removeHistory: (id) => API.delete(`/user/history/${id}`),
  clearHistory: () => API.delete('/user/history'),
  search: (params) => API.get('/admin/users', { params }), // For admin user search
};

// Search API
export const searchAPI = {
  search: (params) => API.get('/search', { params }),
};

// Stats API
export const statsAPI = {
  get: () => API.get('/stats'),
  getDashboard: () => API.get('/stats/dashboard'),
};

// Admin API
export const adminAPI = {
  getCrawlLogs: (params) => API.get('/admin/crawl-logs', { params }),
  getCrawlLogLatest: () => API.get('/admin/crawl-logs/latest'),
  getCrawlLogDetail: (id) => API.get(`/admin/crawl-logs/${id}`),
  getActiveCrawl: () => API.get('/admin/crawl-logs/active'),
  triggerCrawl: (data) => API.post('/admin/crawl-trigger', data),
  crawlUrl: (data) => API.post('/admin/crawl-url', data),
  stopCrawl: () => API.post('/admin/crawl-stop'),
  getCrawlSources: (params) => API.get('/admin/crawl-sources', { params }),
  getCrawlStats: () => API.get('/admin/crawl-stats'),
  searchStories: (params) => API.get('/admin/stories/search', { params }),
  getStories: (params) => API.get('/admin/stories', { params }),
  getUsers: (params) => API.get('/admin/users', { params }),
  updateUserRole: (id, role) => API.patch(`/admin/users/${id}/role`, { role }),
  deleteUser: (id) => API.delete(`/admin/users/${id}`),
};

// Pages API
export const pagesAPI = {
  get: (slug) => API.get(`/pages/${slug}`),
  list: () => API.get('/pages'),
  save: (slug, data) => API.put(`/pages/${slug}`, data),
  publish: (slug, isPublished) => API.patch(`/pages/${slug}/publish`, { isPublished }),
  delete: (slug) => API.delete(`/pages/${slug}`),
};

// Purchases API
export const purchasesAPI = {
  getPricing: () => API.get('/purchases/pricing'),
  getMy: () => API.get('/purchases/my'),
  check: (storyId) => API.get(`/purchases/check/${storyId}`),
  create: (data) => API.post('/purchases/create', data),
  adminList: (params) => API.get('/purchases/admin/list', { params }),
  adminConfirm: (id) => API.post(`/purchases/${id}/confirm`),
  adminReject: (id) => API.post(`/purchases/${id}/reject`),
  adminUnlock: (data) => API.post('/purchases/admin/unlock', data),
  adminUnlocks: (params) => API.get('/purchases/admin/unlocks', { params }),
  adminRemoveUnlock: (id) => API.delete(`/purchases/admin/unlock/${id}`),
  adminCustomPrice: (data) => API.post('/purchases/admin/custom-price', data),
  adminGetSettings: () => API.get('/purchases/admin/settings'),
  adminUpdateSettings: (data) => API.put('/purchases/admin/settings', data),
  // MoMo Gateway
  createMoMoPayment: (data) => API.post('/purchases/momo/create', data),
  getMoMoConfig: () => API.get('/purchases/momo/config'),
  queryMoMoTransaction: (orderId) => API.get(`/purchases/momo/query/${orderId}`),
  adminUpdateMoMoSettings: (data) => API.post('/purchases/momo/settings', data),
  // VNPay Gateway
  createVNPayPayment: (data) => API.post('/purchases/vnpay/create', data),
  adminUpdateVNPaySettings: (data) => API.post('/purchases/vnpay/settings', data),
  // ZaloPay Gateway
  createZaloPayPayment: (data) => API.post('/purchases/zalopay/create', data),
  adminUpdateZaloPaySettings: (data) => API.post('/purchases/zalopay/settings', data),
};

// Site Settings API
export const siteSettingsAPI = {
  get: () => API.get('/site-settings'),
  updateSiteName: (siteName) => API.put('/site-settings/site-name', { siteName }),
  updateContactEmail: (contactEmail) => API.put('/site-settings/contact-email', { contactEmail }),
  getPayment: () => API.get('/site-settings/payment'),
  getPaymentAdmin: () => API.get('/site-settings/payment/admin'),
  updatePayment: (data) => API.put('/site-settings/payment', data),
  uploadLogo: (file) => {
    const formData = new FormData();
    formData.append('logo', file);
    return API.post('/site-settings/logo', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  uploadFavicon: (file) => {
    const formData = new FormData();
    formData.append('favicon', file);
    return API.post('/site-settings/favicon', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
  deleteLogo: () => API.delete('/site-settings/logo'),
  deleteFavicon: () => API.delete('/site-settings/favicon'),
  getPurchaseConfig: () => API.get('/site-settings/purchase-config'),
  updatePurchaseConfig: (data) => API.put('/site-settings/purchase-config', data),
};

export default API;
