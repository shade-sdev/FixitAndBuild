// Backoffice accounts (admins only, except changing your own password).
// There's no email provider yet (Phase 5), so a new account or a reset gets a one-time password
// that the admin passes on; the person changes it after signing in.
import type { AdminUserRow, StaffRole, TempPassword } from '../src/app/core/models/admin.js';
import { STAFF_ROLES } from '../src/app/core/models/admin.js';
import { hashPassword, MIN_PASSWORD, tempPassword, verifyPassword, type Caller } from './_auth.js';
import { isUuid } from './_admin-posts.js';
import { postCounts } from './_admin-taxonomy.js';
import { HttpError } from './_http.js';
import { db } from './_supabase.js';

type Row = Record<string, unknown>;
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data;
}

const COLS = 'id, email, name, role, author_id, is_blocked, last_active_at, author:authors(slug, name)';

function toUser(r: Row, counts: Map<string, number>): AdminUserRow {
  const author = r['author'] as Row | null;
  return {
    id: r['id'] as string,
    email: r['email'] as string,
    name: r['name'] as string,
    role: r['role'] as StaffRole,
    authorSlug: (author?.['slug'] as string | undefined) ?? null,
    authorName: (author?.['name'] as string | undefined) ?? null,
    isBlocked: !!r['is_blocked'],
    lastActiveAt: (r['last_active_at'] as string | null) ?? null,
    posts: r['author_id'] ? (counts.get(r['author_id'] as string) ?? 0) : 0,
  };
}

export async function listUsers(): Promise<AdminUserRow[]> {
  const [rows, counts] = await Promise.all([db().from('staff_users').select(COLS).order('name'), postCounts('author_id')]);
  return (check(rows) as unknown as Row[]).map((r) => toUser(r, counts));
}

async function getUser(id: string): Promise<AdminUserRow> {
  const row = check(await db().from('staff_users').select(COLS).eq('id', id).maybeSingle()) as Row | null;
  if (!row) throw new HttpError(404, 'User not found.');
  return toUser(row, await postCounts('author_id'));
}

async function parseUser(body: unknown): Promise<Row> {
  if (!isObj(body)) throw new HttpError(400, 'Invalid user.');
  const email = text(body['email'], 200).toLowerCase();
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(422, 'Enter a valid email address.');
  const name = text(body['name'], 120);
  if (!name) throw new HttpError(422, 'Enter a name.');
  const role = STAFF_ROLES.find((r) => r === body['role']);
  if (!role) throw new HttpError(422, 'Choose a role.');
  let authorId: string | null = null;
  const authorSlug = text(body['authorSlug'], 80);
  if (authorSlug) {
    const a = check(await db().from('authors').select('id').eq('slug', authorSlug).maybeSingle()) as Row | null;
    if (!a) throw new HttpError(422, 'That author profile doesn’t exist.');
    authorId = a['id'] as string;
  }
  return { email, name, role, author_id: authorId, is_blocked: body['isBlocked'] === true };
}

function emailTaken(err: unknown): unknown {
  return (err as { code?: string }).code === '23505' ? new HttpError(409, 'An account with this email already exists.') : err;
}

export async function createUser(body: unknown): Promise<TempPassword> {
  const record = await parseUser(body);
  const password = tempPassword();
  const r = await db().from('staff_users').insert({ ...record, password_hash: hashPassword(password) }).select('id').single();
  if (r.error) throw emailTaken(r.error);
  return { user: await getUser((r.data as Row)['id'] as string), password };
}

/** The last admin can't be demoted, blocked or deleted: someone must always be able to manage accounts. */
async function assertNotLastAdmin(id: string): Promise<void> {
  const admins = check(await db().from('staff_users').select('id').eq('role', 'admin').eq('is_blocked', false)) as Row[];
  if (admins.length === 1 && admins[0]?.['id'] === id) {
    throw new HttpError(409, 'This is the only active admin. Make someone else an admin first.');
  }
}

export async function updateUser(caller: Caller, id: string, body: unknown): Promise<AdminUserRow> {
  if (!isUuid(id)) throw new HttpError(404, 'User not found.');
  const record = await parseUser(body);
  if (record['role'] !== 'admin' || record['is_blocked']) {
    if (id === caller.id && record['is_blocked']) throw new HttpError(409, 'You can’t block your own account.');
    await assertNotLastAdmin(id);
  }
  const r = await db().from('staff_users').update(record).eq('id', id).select('id').maybeSingle();
  if (r.error) throw emailTaken(r.error);
  if (!r.data) throw new HttpError(404, 'User not found.');
  return getUser(id);
}

export async function resetPassword(id: string): Promise<TempPassword> {
  if (!isUuid(id)) throw new HttpError(404, 'User not found.');
  const password = tempPassword();
  const r = await db().from('staff_users').update({ password_hash: hashPassword(password) }).eq('id', id).select('id').maybeSingle();
  if (r.error) throw r.error;
  if (!r.data) throw new HttpError(404, 'User not found.');
  return { user: await getUser(id), password };
}

export async function deleteUser(caller: Caller, id: string): Promise<void> {
  if (!isUuid(id)) throw new HttpError(404, 'User not found.');
  if (id === caller.id) throw new HttpError(409, 'You can’t delete your own account.');
  await assertNotLastAdmin(id);
  check(await db().from('staff_users').delete().eq('id', id));
}

/** Anyone can change their own password, given the current one. */
export async function changeOwnPassword(caller: Caller, body: unknown): Promise<void> {
  if (!isObj(body)) throw new HttpError(400, 'Invalid request.');
  const current = typeof body['current'] === 'string' ? body['current'] : '';
  const next = typeof body['next'] === 'string' ? body['next'] : '';
  if (next.length < MIN_PASSWORD) throw new HttpError(422, `Use at least ${MIN_PASSWORD} characters.`);
  if (next.length > 200) throw new HttpError(422, 'That password is too long.');
  const row = check(await db().from('staff_users').select('password_hash').eq('id', caller.id).single()) as Row;
  if (!verifyPassword(current, row['password_hash'] as string)) throw new HttpError(422, 'Your current password is incorrect.');
  check(await db().from('staff_users').update({ password_hash: hashPassword(next) }).eq('id', caller.id));
}
