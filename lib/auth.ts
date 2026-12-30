import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, scrypt, scryptSync, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cookies } from 'next/headers';
import { db } from './db';
import { fail } from './http';

const COOKIE = 'studio_session';
const secret = () => {
  const s = process.env.APP_SECRET;
  if (!s || s.length < 32) throw new Error('APP_SECRET must be at least 32 characters');
  return s;
};
const sign = (v: string) => createHmac('sha256', secret()).update(v).digest('base64url');
const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

export function hashPassword(pw: string) {
  const salt = randomBytes(16).toString('hex');
  return `${salt}:${scryptSync(pw, salt, 64).toString('hex')}`;
}
// Off the main thread, so many people signing in at once do not stall everyone else.
const derive = promisify(scrypt) as (pw: string, salt: string, len: number) => Promise<Buffer>;
export async function checkPassword(pw: string, stored: string) {
  const [salt, hash] = stored.split(':');
  return same((await derive(pw, salt, 64)).toString('hex'), hash);
}

export async function startSession(userId: number) {
  const body = `${userId}.${Date.now() + 7 * 864e5}`;
  (await cookies()).set(COOKIE, `${body}.${sign(body)}`, {
    httpOnly: true, sameSite: 'lax', path: '/', maxAge: 7 * 86400,
    secure: process.env.NODE_ENV === 'production' && !process.env.INSECURE_COOKIES,
  });
}
export const endSession = async () => { (await cookies()).delete(COOKIE); };

export type User = { id: number; email: string; name: string; role: 'admin' | 'client'; client_id: number | null };

export async function currentUser(): Promise<User | null> {
  const raw = (await cookies()).get(COOKIE)?.value;
  if (!raw) return null;
  const [id, exp, mac] = raw.split('.');
  if (!mac || !same(mac, sign(`${id}.${exp}`)) || Number(exp) < Date.now()) return null;
  const [u] = await db()<User[]>`select id, email, name, role, client_id from users where id = ${Number(id)}`;
  return u ?? null;
}

/** Throws unless the user may act on this client. Every client-scoped route goes through here. */
export function assertClient(user: User, clientId: number) {
  if (user.role !== 'admin' && user.client_id !== clientId) fail(404, 'Not found');
}
export const assertAdmin = (user: User) => { if (user.role !== 'admin') fail(403, 'Admins only'); };

// Integration tokens are stored encrypted (AES-256-GCM).
const key = () => createHash('sha256').update(`enc:${secret()}`).digest();
export function encrypt(text: string) {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const out = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), out]).toString('base64');
}
export function decrypt(blob: string) {
  if (!blob) return '';
  const b = Buffer.from(blob, 'base64');
  const d = createDecipheriv('aes-256-gcm', key(), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
