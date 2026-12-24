const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000';

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  token?: string;
  skipAutoRefresh?: boolean;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    /** Full parsed JSON error body, for routes that attach structured detail (e.g. `shortages`). */
    public body?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const SESSION_STORAGE_KEY = 'hms.session';

let refreshPromise: Promise<string | null> | null = null;

/**
 * Deduplicated silent refresh. If multiple parallel requests hit 401 simultaneously,
 * only one refresh HTTP request is sent, and all queued requests wait for the same promise.
 */
async function performSilentRefresh(): Promise<string | null> {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      let rawSession: string | null = null;
      try {
        rawSession = localStorage.getItem(SESSION_STORAGE_KEY);
      } catch {
        // Local storage inaccessible
      }

      const parsedSession = rawSession ? JSON.parse(rawSession) : null;
      // Sent once by sessions saved before the token moved to the cookie only.
      const refreshToken = parsedSession?.refreshToken;

      const res = await fetch(`${API_BASE_URL}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ refreshToken }),
      });

      if (!res.ok) {
        // Refresh token expired or revoked - clear stored session
        try {
          localStorage.removeItem(SESSION_STORAGE_KEY);
        } catch {
          // ignore
        }
        return null;
      }

      const data = await res.json();
      if (data?.token && parsedSession) {
        const { refreshToken: _legacy, ...rest } = parsedSession;
        const updatedSession = { ...rest, token: data.token };
        try {
          localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(updatedSession));
        } catch {
          // ignore
        }
        return data.token as string;
      }
      return null;
    } catch {
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
}

/**
 * Fetch wrapper with credentials and transparent silent refresh on token expiry.
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { body, token, headers, skipAutoRefresh, ...rest } = options;

  let currentToken = token;
  if (!currentToken && typeof window !== 'undefined') {
    try {
      const stored = localStorage.getItem(SESSION_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        currentToken = parsed?.token;
      }
    } catch {
      // ignore
    }
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(currentToken ? { Authorization: `Bearer ${currentToken}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  // Handle 401 with automatic token refresh & retry (excluding auth routes themselves)
  if (
    res.status === 401 &&
    !skipAutoRefresh &&
    path !== '/api/auth/login' &&
    path !== '/api/auth/quick-switch' &&
    path !== '/api/auth/refresh' &&
    path !== '/api/auth/logout'
  ) {
    const newToken = await performSilentRefresh();
    if (newToken) {
      // Retry with the refreshed access token
      return apiRequest<T>(path, {
        ...options,
        token: newToken,
        skipAutoRefresh: true,
      });
    }
  }

  if (!res.ok) {
    const data: unknown = await res.json().catch(() => undefined);
    const message =
      typeof data === 'object' && data && 'error' in data ? String(data.error) : undefined;
    throw new ApiError(
      res.status,
      message ?? `API request failed: ${res.status} ${res.statusText}`,
      data,
    );
  }

  return (await res.json()) as T;
}
