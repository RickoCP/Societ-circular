import { useCallback } from 'react';

export interface CarbonApiClient {
  get: (path: string) => Promise<Record<string, unknown>>;
  post: (path: string, body: Record<string, unknown>) => Promise<Record<string, unknown>>;
}

export function useCarbonApi(token: string | undefined, onUnauthorized?: () => void): CarbonApiClient {
  const call = useCallback(
    async (path: string, method: 'GET' | 'POST', body?: Record<string, unknown>) => {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      if (method === 'POST') headers['Idempotency-Key'] = crypto.randomUUID();
      const res = await fetch(`/api/carbon${path}`, {
        method,
        cache: 'no-store',
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
      if (res.status === 401 && onUnauthorized) onUnauthorized();
      const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(typeof data.error === 'string' ? data.error : `Permintaan Carbon gagal (${res.status})`);
      }
      return data;
    },
    [token, onUnauthorized]
  );

  return {
    get: useCallback((path: string) => call(path, 'GET'), [call]),
    post: useCallback((path: string, body: Record<string, unknown>) => call(path, 'POST', body), [call]),
  };
}
