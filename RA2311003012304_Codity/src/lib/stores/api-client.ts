'use client';

/**
 * Axios-style fetch wrapper with JWT auth, refresh token rotation,
 * correlation IDs, and standardized error handling.
 */
import { useAuthStore } from './auth-store';
import { generateCorrelationId } from './correlation-id';

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
    public correlationId?: string,
  ) {
    super(message);
  }
}

interface RequestOptions extends RequestInit {
  params?: Record<string, string | number | boolean | undefined>;
}

function buildUrl(path: string, params?: RequestOptions['params']): string {
  const url = new URL(path, window.location.origin);
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null) url.searchParams.set(k, String(v));
    }
  }
  return url.toString();
}

let refreshing: Promise<boolean> | null = null;

async function tryRefresh(): Promise<boolean> {
  if (refreshing) return refreshing;
  refreshing = (async () => {
    const refreshToken = useAuthStore.getState().refreshToken;
    if (!refreshToken) return false;
    try {
      const res = await fetch('/api/v1/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken }),
      });
      if (!res.ok) return false;
      const json = await res.json();
      useAuthStore.getState().updateAccessToken(json.data.accessToken);
      return true;
    } catch {
      return false;
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

export async function api<T = unknown>(path: string, opts: RequestOptions = {}): Promise<T> {
  const { params, headers, ...rest } = opts;
  const token = useAuthStore.getState().accessToken;
  const correlationId = generateCorrelationId();
  const finalHeaders: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Correlation-Id': correlationId,
    ...(headers as Record<string, string>),
  };
  if (token) finalHeaders.Authorization = `Bearer ${token}`;

  const res = await fetch(buildUrl(path, params), { ...rest, headers: finalHeaders });
  if (res.status === 204) return undefined as T;

  let json: unknown;
  try {
    json = await res.json();
  } catch {
    throw new ApiError(res.status, 'INVALID_RESPONSE', `Invalid JSON response (status ${res.status})`, undefined, correlationId);
  }

  if (!res.ok) {
    // Try to refresh on 401
    if (res.status === 401 && token && !path.includes('/auth/')) {
      const ok = await tryRefresh();
      if (ok) {
        return api<T>(path, opts);
      }
      useAuthStore.getState().clear();
      if (typeof window !== 'undefined') window.location.href = '/';
    }
    const err = (json as { error?: { code?: string; message?: string; details?: unknown; correlation_id?: string } }).error;
    throw new ApiError(
      res.status,
      err?.code || 'UNKNOWN',
      err?.message || `Request failed with status ${res.status}`,
      err?.details,
      err?.correlation_id || correlationId,
    );
  }
  return (json as { data: T; meta?: unknown }).data;
}

export const apiClient = {
  get: <T>(path: string, opts?: RequestOptions) => api<T>(path, { ...opts, method: 'GET' }),
  post: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
    api<T>(path, { ...opts, method: 'POST', body: JSON.stringify(body) }),
  patch: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
    api<T>(path, { ...opts, method: 'PATCH', body: JSON.stringify(body) }),
  put: <T>(path: string, body?: unknown, opts?: RequestOptions) =>
    api<T>(path, { ...opts, method: 'PUT', body: JSON.stringify(body) }),
  delete: <T>(path: string, opts?: RequestOptions) => api<T>(path, { ...opts, method: 'DELETE' }),
};
