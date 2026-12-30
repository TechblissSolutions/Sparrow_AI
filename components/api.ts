/** The running job's abort signal. Set by Workspace so a Stop button cancels every request the job makes. */
export const jobSignal: { current: AbortSignal | null } = { current: null };

export async function api<T = any>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const send = () => fetch(`/api/${path}`, {
    method,
    headers: method === 'GET' ? undefined : { 'content-type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
    signal: method === 'GET' ? undefined : jobSignal.current ?? undefined,
  });
  let res: Response;
  // Reading is safe to repeat once; anything that changes data is never sent twice.
  try { res = await send().then((r) => (method === 'GET' && [502, 503, 504].includes(r.status) ? send() : r)); }
  catch (e) {
    if ((e as Error).name === 'AbortError') throw e;
    throw new Error('Cannot reach Sparrow. Check your internet connection and try again.');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && path !== 'login') location.href = '/login';
  if (!res.ok) throw new Error(data.error ?? (res.status === 504 ? 'This took too long. Refresh in a minute to see what finished.' : `Something went wrong (${res.status}). Please try again.`));
  return data as T;
}
