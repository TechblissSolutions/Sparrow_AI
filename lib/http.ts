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
