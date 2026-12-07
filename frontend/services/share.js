import { authFetch } from '@/lib/authFetch';
// Share Service - VoiceED
// Database-backed ShareED API calls.

const API_BASE_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1';

export function shareErrorMessage(error, fallback) {
  const status = error instanceof ShareRequestError ? error.status : undefined;
  if (status === 401) return 'Please sign in again to continue.';
  if (status === 403) return 'Your account does not have access to this resource.';
  if (status === 404) return 'This resource is no longer available.';
  if (status === 413) return 'Choose a file that is 25 MB or smaller.';
  if (status === 429) return 'Too many requests. Wait a moment and try again.';
  if (status === 400 && error.message) return error.message;
  return fallback;
}

class ShareRequestError extends Error {
  constructor(status, detail) {
    super(typeof detail === 'string' ? detail : '');
    this.status = status;
  }
}

async function request(endpoint, options = {}, read = response => response.json()) {
  const token =
    typeof window !== 'undefined' ? localStorage.getItem('access_token') : null;

  const headers = { ...options.headers };
  if (options.body && !(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }

  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await authFetch(`${API_BASE_URL}${endpoint}`, {
    ...options,
    headers,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new ShareRequestError(response.status, error?.detail);
  }

  if (response.status === 204) {
    return {};
  }

  return read(response);
}

export const shareService = {
  async getMaterials(params, options = {}) {
    const searchParams = new URLSearchParams();
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined) searchParams.append(key, String(value));
      });
    }
    return request(`/share/materials?${searchParams.toString()}`, options);
  },

  async getMaterial(materialId) {
    return request(`/share/materials/${materialId}`);
  },

  async getSubjects(options = {}) {
    return request('/share/subjects', options);
  },

  async uploadMaterial(data) {
    return request('/share/materials', {
      method: 'POST',
      body: data,
    });
  },

  async recordDownload(materialId) {
    return request(`/share/materials/${materialId}/download`, { method: 'POST' });
  },

  async getFile(materialId, options) {
    return request(`/share/materials/${materialId}/file`, options, response => response.blob());
  },

  async deleteMaterial(materialId) {
    return request(`/share/materials/${materialId}`, { method: 'DELETE' });
  },
};

export default shareService;
