export class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
export const fail = (status: number, message: string): never => { throw new HttpError(status, message); };

export const GENERIC = 'Something went wrong on our side. Please try again in a few minutes.';
/** Technical failures are logged for you and never shown on screen. Messages the user can act on stay. */
export function publicMessage(e: unknown) {
  if (e instanceof HttpError && ![500, 502, 504].includes(e.status)) return e.message;
  console.error(e instanceof HttpError ? `[${e.status}] ${e.message}` : e);
  return GENERIC;
}

/** Database errors that are the visitor's input or a passing outage, answered properly instead of as a crash. */
export function known(e: unknown): HttpError | null {
  const code = String((e as { code?: string })?.code ?? '');
  if (e instanceof HttpError) return e;
  if (code === '23505') return new HttpError(409, 'That already exists');
  if (['22003', '22P02', '22007', '22008'].includes(code)) return new HttpError(400, 'That value is not valid');
  if (['CONNECT_TIMEOUT', 'CONNECTION_CLOSED', 'CONNECTION_ENDED', 'ECONNREFUSED', 'ECONNRESET', '53300', '57P01'].includes(code)) {
    console.error(e);
    return new HttpError(503, 'Sparrow is busy right now. Please try again in a minute.');
  }
  return null;
}
