const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:5028/api';

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {},
  timeoutMs = 5000
): Promise<T> {
  const token = localStorage.getItem('token');
  const headers = new Headers(options.headers);

  if (!headers.has('Content-Type') && options.body) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), timeoutMs);

  try {
    const response = await fetch(`${API_BASE_URL}${endpoint}`, {
      ...options,
      headers,
      signal: controller.signal,
    });

    if (response.status === 401) {
      localStorage.removeItem('token');
    }

    if (!response.ok) {
      const contentType = response.headers.get('content-type') || '';
      let errorMessage = response.statusText;
      if (contentType.includes('application/json')) {
        const json = await response.json().catch(() => null);
        if (json && typeof json === 'object') {
          const obj = json as Record<string, unknown>;
          errorMessage =
            (typeof obj.message === 'string' && obj.message) ||
            (typeof obj.title === 'string' && obj.title) ||
            JSON.stringify(json);
        } else if (typeof json === 'string') {
          errorMessage = json;
        }
      } else {
        const text = await response.text().catch(() => '');
        if (text) errorMessage = text;
      }
      throw new ApiError(errorMessage || `HTTP ${response.status}`, response.status);
    }

    if (response.status === 204) {
      return undefined as T;
    }

    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      return (await response.json()) as T;
    }
    return undefined as T;
  } finally {
    window.clearTimeout(timeout);
  }
}

export const api = {
  get: <T>(endpoint: string, timeoutMs?: number) =>
    request<T>(endpoint, { method: 'GET' }, timeoutMs),
  post: <T>(endpoint: string, body: unknown, timeoutMs?: number) =>
    request<T>(endpoint, { method: 'POST', body: JSON.stringify(body) }, timeoutMs),
  put: <T>(endpoint: string, body: unknown, timeoutMs?: number) =>
    request<T>(endpoint, { method: 'PUT', body: JSON.stringify(body) }, timeoutMs),
  delete: <T = void>(endpoint: string, timeoutMs?: number) =>
    request<T>(endpoint, { method: 'DELETE' }, timeoutMs),
};

export default api;
