// Backoffice sign-in: pbkdf2 password hashes and HS256 tokens (same scheme as techbridge).
// The token only proves who you are; role and blocked status are re-read from staff_users on every
// request (see requireStaff), so demoting or blocking someone takes effect immediately.
import { createHmac, pbkdf2Sync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

import type { StaffRole, StaffUser } from '../src/app/core/models/admin.js';
import { STAFF_ROLES } from '../src/app/core/models/admin.js';
import { type ApiRequest, HttpError } from './_http.js';
import { db } from './_supabase.js';

const TOKEN_TTL_MS = 8 * 60 * 60 * 1000;
const DEV_SECRET = 'dev-only-jwt-secret-set-JWT_SECRET';

function secret(): string {
  const value = process.env['JWT_SECRET'];
  if (value && value.length >= 32) return value;
  if (process.env['VERCEL_ENV'] === 'production' || process.env['NODE_ENV'] === 'production') {
    throw new Error('JWT_SECRET must be set (32+ characters) in production');
  }
  return DEV_SECRET;
}

export interface TokenPayload {
  sub: string;
  /** Expiry, epoch milliseconds (the app reads it too). */
  exp: number;
}

export function signToken(userId: string): string {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const body = Buffer.from(JSON.stringify({ sub: userId, aud: 'staff', exp: Date.now() + TOKEN_TTL_MS })).toString(
    'base64url',
  );
  const sig = createHmac('sha256', secret()).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const [header, body, sig] = token.split('.');
    if (!header || !body || !sig) return null;
    const expected = createHmac('sha256', secret()).update(`${header}.${body}`).digest();
    const given = Buffer.from(sig, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString()) as Record<string, unknown>;
    if (payload['aud'] !== 'staff' || typeof payload['sub'] !== 'string' || typeof payload['exp'] !== 'number') return null;
    if (Date.now() > payload['exp']) return null;
    return { sub: payload['sub'], exp: payload['exp'] };
  } catch {
    return null;
  }
}

// ── Passwords ────────────────────────────────────────────────────────────────

const PBKDF2_ROUNDS = 210_000;

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const hash = pbkdf2Sync(password, salt, PBKDF2_ROUNDS, 64, 'sha512').toString('hex');
  return `${PBKDF2_ROUNDS}$${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [roundsPart, rest] = stored.includes('$') ? stored.split('$') : ['100000', stored];
  const [salt, hash] = (rest ?? '').split(':');
  const rounds = Number(roundsPart);
  if (!salt || !hash || !Number.isInteger(rounds)) return false;
  const derived = pbkdf2Sync(password, salt, rounds, 64, 'sha512');
  const expected = Buffer.from(hash, 'hex');
  return derived.length === expected.length && timingSafeEqual(derived, expected);
}

/** Readable one-time password, e.g. "maple-7392-river-quartz". Shown once to the admin who made it. */
export function tempPassword(): string {
  const words = ['maple', 'river', 'quartz', 'cedar', 'anvil', 'ember', 'harbor', 'falcon', 'copper', 'willow',
    'granite', 'summit', 'lantern', 'timber', 'meadow', 'chisel', 'beacon', 'orchid', 'pepper', 'tundra'];
  const pick = () => words[randomInt(words.length)];
  return `${pick()}-${randomInt(1000, 10000)}-${pick()}-${pick()}`;
}

export const MIN_PASSWORD = 10;

// ── Request helpers ──────────────────────────────────────────────────────────

export function bearer(req: ApiRequest): string | null {
  const auth = req.headers['authorization'];
  const value = Array.isArray(auth) ? auth[0] : auth;
  return value?.startsWith('Bearer ') ? value.slice(7) : null;
}

export interface Caller extends StaffUser {
  authorId: string | null;
}

type Row = Record<string, unknown>;

export const STAFF_COLS = 'id, email, name, role, is_blocked, last_active_at, author_id, author:authors(slug)';

export function toStaffUser(row: Row): Caller {
  const role = row['role'] as StaffRole;
  return {
    id: row['id'] as string,
    email: row['email'] as string,
    name: row['name'] as string,
    role: STAFF_ROLES.includes(role) ? role : 'author',
    authorSlug: ((row['author'] as Row | null)?.['slug'] as string | undefined) ?? null,
    authorId: (row['author_id'] as string | null) ?? null,
  };
}

/** The signed-in staff member, or a 401. Blocked or deleted accounts are refused even with a valid token. */
export async function requireStaff(req: ApiRequest): Promise<Caller> {
  const token = bearer(req);
  const payload = token ? verifyToken(token) : null;
  if (!payload) throw new HttpError(401, token ? 'Your session has expired. Please sign in again.' : 'Please sign in.');

  const { data, error } = await db().from('staff_users').select(STAFF_COLS).eq('id', payload.sub).maybeSingle();
  if (error) throw error;
  const row = data as Row | null;
  if (!row || row['is_blocked']) throw new HttpError(401, 'This account no longer has access.');

  // "Last active" on the Users page; written at most every five minutes.
  const last = row['last_active_at'] ? Date.parse(row['last_active_at'] as string) : 0;
  if (Date.now() - last > 5 * 60 * 1000) {
    void db().from('staff_users').update({ last_active_at: new Date().toISOString() }).eq('id', payload.sub).then(() => undefined);
  }
  return toStaffUser(row);
}

// ── Login throttling ─────────────────────────────────────────────────────────
// Per-instance memory: slows down guessing from one address without extra infrastructure.
// (Serverless instances are short-lived, so this is a speed bump, not a lockout.)

const attempts = new Map<string, { count: number; until: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 8;

export function checkLoginRate(key: string): void {
  const entry = attempts.get(key);
  if (entry && entry.until > Date.now() && entry.count >= MAX_ATTEMPTS) {
    throw new HttpError(429, 'Too many sign-in attempts. Wait 15 minutes and try again.');
  }
}

export function recordLoginFailure(key: string): void {
  const entry = attempts.get(key);
  if (!entry || entry.until < Date.now()) attempts.set(key, { count: 1, until: Date.now() + WINDOW_MS });
  else entry.count++;
}

export function clearLoginFailures(key: string): void {
  attempts.delete(key);
}

/** A login attempt by an unknown email takes as long as a real one, so emails can't be probed by timing. */
export function burnPasswordCheck(password: string): void {
  verifyPassword(password, `${PBKDF2_ROUNDS}$00:${'0'.repeat(128)}`);
}
