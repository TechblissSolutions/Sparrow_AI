/** The running job's abort signal. Set by Workspace so a Stop button cancels every request the job makes. */
export const jobSignal: { current: AbortSignal | null } = { current: null };

export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const res = await fetch(`/api/${path}`, {
    method,
    headers: method === 'GET' ? undefined : { 'content-type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    signal: method === 'GET' ? undefined : jobSignal.current ?? undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== 'login') location.href = '/login';
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}
