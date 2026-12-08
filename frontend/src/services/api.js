const API_URL = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000').replace(/\/+$/, '');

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

  const res = await fetch(`${API_URL}${path}`, {
    credentials: 'include',
    headers: isFormData ? headers : { 'Content-Type': 'application/json', ...headers },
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
  register: (payload) => request('/auth/register', { method: 'POST', body: payload }),
  login: (payload) => request('/auth/login', { method: 'POST', body: payload }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  me: () => request('/auth/me'),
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
