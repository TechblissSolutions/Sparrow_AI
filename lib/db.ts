import postgres from 'postgres';

const g = globalThis as unknown as { _sql?: ReturnType<typeof postgres> };
export function db() {
  if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is not set');
  // prepare:false is required for Supabase's transaction pooler.
  return (g._sql ??= postgres(process.env.DATABASE_URL, { prepare: false, max: 5, connect_timeout: 10, idle_timeout: 20, max_lifetime: 60 * 30 }));
}
