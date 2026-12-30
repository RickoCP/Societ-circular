import { useCallback, useMemo } from 'react';

export interface CarbonRequestOptions {
  signal?: AbortSignal;
  idempotencyKey?: string;
}

export interface CarbonApiClient {
  get: (path: string, opts?: CarbonRequestOptions) => Promise<Record<string, unknown>>;
  post: (path: string, body: Record<string, unknown>, opts?: CarbonRequestOptions) => Promise<Record<string, unknown>>;
}

export function useCarbonApi(token: string | undefined, onUnauthorized?: () => void): CarbonApiClient {
  const call = useCallback(
    async (path: string, method: 'GET' | 'POST', body?: Record<string, unknown>, opts?: CarbonRequestOptions) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      if (method === 'POST') headers['Idempotency-Key'] = opts?.idempotencyKey ?? crypto.randomUUID();
      const res = await fetch(`/api/carbon${path}`, {
        method,
        cache: 'no-store',
        headers,
        signal: opts?.signal,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      if (res.status === 401 && onUnauthorized) onUnauthorized();
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        const msg = typeof data.error === 'string' ? data.error : `Permintaan Carbon gagal (${res.status})`;
        const err = new Error(msg) as Error & { status?: number; code?: string; payload?: Record<string, unknown> };
        err.status = res.status;
        if (typeof data.code === 'string') err.code = data.code;
        err.payload = data;
        throw err;
      }
      return data;
    },
    [token, onUnauthorized]
  );

  const get = useCallback((path: string, opts?: CarbonRequestOptions) => call(path, 'GET', undefined, opts), [call]);
  const post = useCallback(
    (path: string, body: Record<string, unknown>, opts?: CarbonRequestOptions) => call(path, 'POST', body, opts),
    [call]
  );

  return useMemo(() => ({ get, post }), [get, post]);
}
