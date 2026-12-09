/**
 * Creates the first backoffice admin, or resets an existing account's password and makes it an admin.
 *
 *   pnpm admin:create you@example.com "Your Name" [author-slug]
 *
 * Prints a one-time password: sign in at /admin/login, then change it under your account menu.
 * The optional author slug links the account to a public byline (e.g. marcus-chen).
 */
import { createClient } from '@supabase/supabase-js';

import { hashPassword, tempPassword } from '../api/_auth.ts';

async function main(): Promise<void> {
  const [email = '', name = '', authorSlug] = process.argv.slice(2);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !name.trim()) {
    console.error('Usage: pnpm admin:create you@example.com "Your Name" [author-slug]');
    process.exitCode = 1;
    return;
  }
  const url = process.env['SUPABASE_URL'];
  const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
  if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set in .env');
  const db = createClient(url, key, { auth: { persistSession: false } });

  let authorId: string | null = null;
  if (authorSlug) {
    const { data, error } = await db.from('authors').select('id').eq('slug', authorSlug).maybeSingle();
    if (error) throw error;
    if (!data) throw new Error(`No author with slug "${authorSlug}".`);
    authorId = data.id as string;
  }

  const password = tempPassword();
  const record = {
    email: email.toLowerCase(),
    name: name.trim(),
    role: 'admin',
    is_blocked: false,
    password_hash: hashPassword(password),
    ...(authorSlug ? { author_id: authorId } : {}),
  };

  const { data: existing, error: findError } = await db.from('staff_users').select('id').ilike('email', record.email).maybeSingle();
  if (findError) throw findError;
  const { error } = existing
    ? await db.from('staff_users').update(record).eq('id', existing.id as string)
    : await db.from('staff_users').insert(record);
  if (error) throw error;

  console.log(`\n${existing ? 'Updated' : 'Created'} admin ${record.email}`);
  console.log(`One-time password: ${password}`);
  console.log('Sign in at /admin/login and change it from the account menu.\n');
}

main().catch((err: unknown) => {
  const code = (err as { code?: string }).code;
  console.error(
    code === 'PGRST205' || code === '42P01'
      ? 'The staff_users table is missing: run supabase/migrations/002_backoffice.sql in the Supabase SQL editor first.'
      : err,
  );
  process.exitCode = 1;
});
