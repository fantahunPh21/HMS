const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? 'http://localhost:4000';

export interface ApiRequestOptions extends Omit<RequestInit, 'body'> {
  body?: unknown;
  token?: string;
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

/**
 * Thin fetch wrapper. Deliberately does not do offline queueing itself —
 * screens write to Dexie (src/lib/db.ts) first and a background sync
 * process is what calls this against `/api/sync`, per guide Section 7.
 * Direct calls here are for read-only/online-only operations (e.g. login).
 */
export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { body, token, headers, ...rest } = options;

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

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
