export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api/v1';

export const API_ORIGIN =
  process.env.NEXT_PUBLIC_API_ORIGIN ?? 'http://localhost:3001';

export type UserRole =
  | 'MAIN_ADMIN'
  | 'BRANCH_ADMIN'
  | 'SUPERVISOR'
  | 'DRIVER'
  | 'CONDUCTOR'
  | 'ATTENDANT';

export interface SessionUser {
  id: string;
  branchId: string;
  role: UserRole;
  name: string;
  phone: string;
  email: string | null;
}

export interface AuthPayload {
  accessToken: string;
  refreshToken: string;
  user: SessionUser;
}

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

const AUTH_STORAGE_KEY = 'stfms_auth_v1';

export function getStoredAuth(): AuthPayload | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(AUTH_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as AuthPayload) : null;
  } catch {
    return null;
  }
}

export function setStoredAuth(payload: AuthPayload | null): void {
  if (typeof window === 'undefined') return;
  if (!payload) {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    return;
  }
  window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(payload));
}

export function resolveApiFileUrl(pathOrUrl: string | null | undefined): string | null {
  if (!pathOrUrl) return null;
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }
  return `${API_ORIGIN}${pathOrUrl.startsWith('/') ? '' : '/'}${pathOrUrl}`;
}

async function tryRefreshToken(refreshToken: string): Promise<AuthPayload | null> {
  try {
    const res = await fetch(`${API_BASE_URL}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ refreshToken }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as AuthPayload;
    setStoredAuth(data);
    return data;
  } catch {
    return null;
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { skipAuth?: boolean } = {},
): Promise<T> {
  const auth = options.skipAuth ? null : getStoredAuth();
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (auth?.accessToken) {
    headers.set('Authorization', `Bearer ${auth.accessToken}`);
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR', 'Unable to reach API server');
  }

  if (res.status === 401 && auth?.refreshToken && !options.skipAuth) {
    const refreshed = await tryRefreshToken(auth.refreshToken);
    if (refreshed) {
      headers.set('Authorization', `Bearer ${refreshed.accessToken}`);
      res = await fetch(`${API_BASE_URL}${path}`, {
        ...options,
        headers,
      });
    } else {
      setStoredAuth(null);
    }
  }

  if (!res.ok) {
    let errBody: { code?: string; message?: string; details?: unknown } = {};
    try {
      errBody = (await res.json()) as typeof errBody;
    } catch {
      // ignore non-json error
    }
    throw new ApiError(
      res.status,
      errBody.code ?? (res.status === 401 ? 'UNAUTHORIZED' : 'UNKNOWN_ERROR'),
      errBody.message ?? res.statusText,
      errBody.details,
    );
  }

  return (await res.json()) as T;
}
