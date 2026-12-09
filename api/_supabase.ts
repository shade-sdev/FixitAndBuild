import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let client: SupabaseClient | null = null;

/**
 * Server-only Supabase client. The service-role key bypasses Row Level Security, so it must never
 * reach the browser: only code under api/ (and server.ts, which mounts it) may import this file.
 * Created on first use so the server can start (and serve static files) without credentials.
 */
export function db(): SupabaseClient {
  if (client) return client;
  const url = process.env['SUPABASE_URL'];
  const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set');
  client = createClient(url, key, { auth: { persistSession: false } });
  return client;
}

/**
 * Errors meaning the database is older than this code — a table (PGRST205/42P01), column
 * (42703/PGRST204) or function (PGRST202) doesn't exist because a migration hasn't been run.
 */
export function isMissingSchema(err: unknown): boolean {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === 'string' && ['PGRST202', 'PGRST204', 'PGRST205', '42P01', '42703'].includes(code);
}
