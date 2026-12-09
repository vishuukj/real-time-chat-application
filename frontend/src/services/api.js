import { resolveBackendUrl } from '@/lib/backendUrl';

const API_URL = resolveBackendUrl(process.env.NEXT_PUBLIC_API_URL);
const AUTH_TOKEN_KEY = 'rtc_auth_token';

export function getAuthToken() {
  try {
    if (typeof window === 'undefined') return null;
    return window.localStorage.getItem(AUTH_TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

export function setAuthToken(token) {
  try {
    if (typeof window === 'undefined') return;
    if (token) {
      window.localStorage.setItem(AUTH_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(AUTH_TOKEN_KEY);
    }
  } catch {
    // Ignore storage errors in private browsing
  }
}

export function clearAuthToken() {
  setAuthToken(null);
}

export class ApiClientError extends Error {
  constructor(message, status, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request(path, options = {}) {
  const { body, headers = {}, ...rest } = options;
  const isFormData = typeof FormData !== 'undefined' && body instanceof FormData;

  const token = getAuthToken();
  const authHeader = token ? { Authorization: `Bearer ${token}` } : {};

  const res = await fetch(`${API_URL}${path}`, {
    credentials: 'include',
    headers: isFormData
      ? { ...authHeader, ...headers }
      : { 'Content-Type': 'application/json', ...authHeader, ...headers },
    body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
    ...rest,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Request failed (${res.status})`;
    throw new ApiClientError(msg, res.status, data?.error?.details);
  }
  return data;
}

export const authApi = {
  register: async (payload) => {
    const data = await request('/auth/register', { method: 'POST', body: payload });
    if (data?.token) setAuthToken(data.token);
    return data;
  },
  login: async (payload) => {
    const data = await request('/auth/login', { method: 'POST', body: payload });
    if (data?.token) setAuthToken(data.token);
    return data;
  },
  logout: async () => {
    try {
      return await request('/auth/logout', { method: 'POST' });
    } finally {
      clearAuthToken();
    }
  },
  me: async () => {
    try {
      return await request('/auth/me');
    } catch (err) {
      if (err?.status === 401) clearAuthToken();
      throw err;
    }
  },
};

export const userApi = {
  search: (q) => request(`/users/search?q=${encodeURIComponent(q)}`),
  getProfile: () => request('/users/profile'),
  updateProfile: (payload) => request('/users/profile', { method: 'PATCH', body: payload }),
};

export const conversationApi = {
  list: () => request('/conversations'),
  createDirect: (userId) => request('/conversations', { method: 'POST', body: { userId } }),
  get: (id) => request(`/conversations/${id}`),
  getMessages: (id, { limit = 30, before } = {}) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (before) params.set('before', before);
    return request(`/conversations/${id}/messages?${params.toString()}`);
  },
  sendMessage: (id, payload) => request(`/conversations/${id}/messages`, { method: 'POST', body: payload }),
  markRead: (id) => request(`/conversations/${id}/read`, { method: 'POST' }),
};

export const messageApi = {
  delete: (id, scope = 'me') => request(`/messages/${id}?scope=${encodeURIComponent(scope)}`, { method: 'DELETE' }),
  markRead: (id) => request(`/messages/${id}/read`, { method: 'POST' }),
};

export const groupApi = {
  create: (payload) => request('/groups', { method: 'POST', body: payload }),
  rename: (id, groupName) => request(`/groups/${id}`, { method: 'PATCH', body: { groupName } }),
  addMembers: (id, members) => request(`/groups/${id}/members`, { method: 'POST', body: { members } }),
  removeMember: (id, userId) => request(`/groups/${id}/members/${userId}`, { method: 'DELETE' }),
};

export const uploadApi = {
  uploadImage: (file) => {
    const form = new FormData();
    form.append('file', file);
    return request('/uploads', { method: 'POST', body: form });
  },
};
