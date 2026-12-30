// Load test for a LOCAL copy only: many people signing in and opening workspaces at once.
// APP_URL=http://localhost:3000 ADMIN_EMAIL=.. ADMIN_PASSWORD=.. node scripts/load.mjs [requests] [at-once]
const base = process.env.APP_URL || 'http://localhost:3000';
if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(base)) throw new Error('Load tests run against localhost only');
const total = Number(process.argv[2] || 2000), atOnce = Number(process.argv[3] || 100);

const login = await fetch(`${base}/api/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD }) });
const cookie = login.headers.get('set-cookie')?.split(';')[0];
if (!cookie) throw new Error('Could not sign in');
const { 0: first } = await (await fetch(`${base}/api/clients`, { headers: { cookie } })).json();
const paths = ['/api/me', '/api/clients', `/api/clients/${first.id}`, '/api/health', '/login'];

const times = [], codes = {};
let next = 0;
const started = Date.now();
await Promise.all(Array.from({ length: atOnce }, async () => {
  while (next < total) {
    const path = paths[next++ % paths.length], t = Date.now();
    try { const r = await fetch(base + path, { headers: { cookie }, signal: AbortSignal.timeout(30000) }); await r.arrayBuffer(); codes[r.status] = (codes[r.status] ?? 0) + 1; }
    catch { codes.failed = (codes.failed ?? 0) + 1; }
    times.push(Date.now() - t);
  }
}));
times.sort((a, b) => a - b);
const at = (p) => times[Math.floor((times.length - 1) * p)];
console.log(JSON.stringify({ requests: total, atOnce, seconds: (Date.now() - started) / 1000, codes, ms: { middle: at(0.5), slow95: at(0.95), slowest: at(1) } }));
