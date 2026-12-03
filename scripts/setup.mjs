// Creates the tables and the first admin user. Safe to run again.
import postgres from 'postgres';
import { readFileSync } from 'node:fs';
import { randomBytes, scryptSync } from 'node:crypto';

const { DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
if (!DATABASE_URL) throw new Error('Set DATABASE_URL');
const sql = postgres(DATABASE_URL, { prepare: false, onnotice: () => {} });
await sql.unsafe(readFileSync(new URL('../db/schema.sql', import.meta.url), 'utf8'));
// Supabase exposes public tables through its REST API; RLS with no policies blocks that route.
await sql.unsafe(['clients','users','accounts','posts','media','versions','packs','creatives','chats','plans','ledger','settings']
  .map((t) => `alter table ${t} enable row level security;`).join(''));
if (ADMIN_EMAIL && ADMIN_PASSWORD) {
  if (ADMIN_PASSWORD.length < 10) throw new Error('ADMIN_PASSWORD must be at least 10 characters');
  const salt = randomBytes(16).toString('hex');
  const hash = `${salt}:${scryptSync(ADMIN_PASSWORD, salt, 64).toString('hex')}`;
  await sql`insert into users (email, name, password_hash, role)
    values (${ADMIN_EMAIL.toLowerCase()}, 'Admin', ${hash}, 'admin') on conflict (email) do nothing`;
  console.log('Admin ready:', ADMIN_EMAIL);
}
console.log('Database ready');
await sql.end();
