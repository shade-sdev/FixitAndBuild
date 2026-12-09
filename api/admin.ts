// Backoffice API — one function for every /api/admin/* route (vercel.json rewrites them to
// /api/admin?path=…; server.ts mounts the same handler for local runs). Everything except login
// needs a staff token, and every write checks the caller's role (src/app/core/models/admin.ts).
import type { VercelRequest, VercelResponse } from '@vercel/node';

import type { Capability, LoginResponse, StaffUser } from '../src/app/core/models/admin.js';
import { can } from '../src/app/core/models/admin.js';
import { adReport, deleteAdvertiser, deleteCampaign, listAdvertisers, listCampaigns, saveAdvertiser, saveCampaign } from './_ads.js';
import { getDashboard } from './_admin-dashboard.js';
import { deleteRedirect, listRedirects, saveRedirect, seoAudit } from './_admin-seo.js';
import { addShares, deleteShare, socialStatus, listShares, runDueShares, sendShareNow, updateShare } from './_admin-social.js';
import { getAdminSettings, getRobots, saveRobots, saveSettings } from './_settings.js';
import { deleteMedia, getMedia, listMedia, registerMedia, updateMedia, uploadTicket } from './_admin-media.js';
import { bulkPosts, getPost, listPosts, savePost } from './_admin-posts.js';
import { linkPreview, linkPreviewImage } from './_link-preview.js';
import {
  deleteCategory,
  deleteAuthor,
  deleteTags,
  listAuthors,
  listCategories,
  listTags,
  mergeTags,
  reorderCategories,
  saveAuthor,
  saveCategory,
  saveTag,
} from './_admin-taxonomy.js';
import { changeOwnPassword, createUser, deleteUser, listUsers, resetPassword, updateUser } from './_admin-users.js';
import {
  burnPasswordCheck,
  type Caller,
  checkLoginRate,
  clearLoginFailures,
  recordLoginFailure,
  requireStaff,
  signToken,
  STAFF_COLS,
  toStaffUser,
  verifyPassword,
} from './_auth.js';
import { type ApiRequest, type ApiResponse, HttpError, siteOrigin, str } from './_http.js';
import { db, isMissingSchema } from './_supabase.js';

type Row = Record<string, unknown>;

function publicUser(caller: Caller): StaffUser {
  return { id: caller.id, email: caller.email, name: caller.name, role: caller.role, authorSlug: caller.authorSlug };
}

function requireCap(caller: Caller, capability: Capability): void {
  if (!can(caller.role, capability)) throw new HttpError(403, 'Your role doesn’t allow this.');
}

function clientKey(req: ApiRequest): string {
  const fwd = req.headers['x-forwarded-for'];
  return (Array.isArray(fwd) ? fwd[0] : fwd)?.split(',')[0]?.trim() || 'local';
}

async function login(req: ApiRequest): Promise<LoginResponse> {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const email = typeof body['email'] === 'string' ? body['email'].trim().toLowerCase().slice(0, 200) : '';
  const password = typeof body['password'] === 'string' ? body['password'].slice(0, 200) : '';
  if (!email || !password) throw new HttpError(400, 'Enter your email and password.');

  const key = `${clientKey(req)}|${email}`;
  checkLoginRate(key);
  const { data, error } = await db()
    .from('staff_users')
    .select(`${STAFF_COLS}, password_hash`)
    .ilike('email', email.replace(/[%_\\]/g, '\\$&'))
    .maybeSingle();
  if (error) throw error;
  const row = data as Row | null;
  if (!row) burnPasswordCheck(password);
  if (!row || !verifyPassword(password, row['password_hash'] as string)) {
    recordLoginFailure(key);
    throw new HttpError(401, 'That email and password don’t match an account.');
  }
  if (row['is_blocked']) throw new HttpError(403, 'This account has been blocked. Contact an admin.');
  clearLoginFailures(key);

  const user = toStaffUser(row);
  void db().from('staff_users').update({ last_active_at: new Date().toISOString() }).eq('id', user.id).then(() => undefined);
  return { token: signToken(user.id), user: publicUser(user) };
}

async function route(req: ApiRequest, method: string, parts: string[]): Promise<unknown> {
  const [resource = '', id, sub] = parts;

  if (resource === 'login') {
    if (method !== 'POST') throw new HttpError(405, 'Method not allowed');
    return login(req);
  }

  const caller = await requireStaff(req);
  const body = req.body;

  switch (resource) {
    case 'me':
      if (id === 'password' && method === 'POST') return changeOwnPassword(caller, body).then(() => ({ ok: true }));
      if (!id && method === 'GET') return publicUser(caller);
      break;

    case 'dashboard':
      if (method === 'GET') return getDashboard();
      break;

    case 'posts':
      if (id === 'bulk' && method === 'POST') return bulkPosts(caller, body);
      if (!id && method === 'GET') return listPosts(req.query);
      if (!id && method === 'POST') return savePost(caller, null, body);
      if (id && method === 'GET') return getPost(id);
      if (id && method === 'PUT') return savePost(caller, id, body);
      break;

    case 'categories':
      if (method === 'GET' && !id) return listCategories();
      requireCap(caller, 'taxonomy.manage');
      if (id === 'reorder' && method === 'POST') return reorderCategories(body);
      if (!id && method === 'POST') return saveCategory(null, body);
      if (id && method === 'PUT') return saveCategory(id, body);
      if (id && method === 'DELETE') return deleteCategory(id);
      break;

    case 'tags':
      if (method === 'GET' && !id) return listTags();
      requireCap(caller, 'taxonomy.manage');
      if (id === 'merge' && method === 'POST') return mergeTags(body);
      if (id === 'delete' && method === 'POST') return deleteTags(body);
      if (!id && method === 'POST') return saveTag(null, body);
      if (id && method === 'PUT') return saveTag(id, body);
      break;

    case 'authors':
      if (method === 'GET' && !id) return listAuthors();
      requireCap(caller, 'taxonomy.manage');
      if (!id && method === 'POST') return saveAuthor(null, body);
      if (id && method === 'PUT') return saveAuthor(id, body);
      if (id && method === 'DELETE') return deleteAuthor(id);
      break;

    case 'users':
      requireCap(caller, 'users.manage');
      if (!id && method === 'GET') return listUsers();
      if (!id && method === 'POST') return createUser(body);
      if (id && sub === 'reset-password' && method === 'POST') return resetPassword(id);
      if (id && !sub && method === 'PUT') return updateUser(caller, id, body);
      if (id && !sub && method === 'DELETE') return deleteUser(caller, id).then(() => ({ ok: true }));
      break;

    case 'link-preview':
      if (!id && method === 'POST') return linkPreview(body);
      if (id === 'image' && method === 'POST') return linkPreviewImage(body);
      break;

    case 'settings':
      requireCap(caller, 'settings.manage');
      if (!id && method === 'GET') return getAdminSettings();
      if (!id && method === 'PUT') return saveSettings(body);
      break;

    case 'ads':
      requireCap(caller, 'ads.manage');
      if (id === 'report' && method === 'GET') return adReport(req.query);
      if (id === 'advertisers') {
        if (!sub && method === 'GET') return listAdvertisers();
        if (!sub && method === 'POST') return saveAdvertiser(null, body);
        if (sub && method === 'PUT') return saveAdvertiser(sub, body);
        if (sub && method === 'DELETE') return deleteAdvertiser(sub);
      }
      if (id === 'campaigns') {
        if (!sub && method === 'GET') return listCampaigns();
        if (!sub && method === 'POST') return saveCampaign(null, body);
        if (sub && method === 'PUT') return saveCampaign(sub, body);
        if (sub && method === 'DELETE') return deleteCampaign(sub);
      }
      break;

    case 'seo':
      requireCap(caller, 'seo.manage');
      if (id === 'audit' && method === 'GET') return seoAudit();
      if (id === 'robots' && method === 'GET') return getRobots();
      if (id === 'robots' && method === 'PUT') return saveRobots(body);
      if (id === 'redirects') {
        if (!sub && method === 'GET') return listRedirects();
        if (!sub && method === 'POST') return saveRedirect(null, body);
        if (sub && method === 'PUT') return saveRedirect(sub, body);
        if (sub && method === 'DELETE') return deleteRedirect(sub);
      }
      break;

    case 'social':
      requireCap(caller, 'social.manage');
      if (!id && method === 'GET') {
        // Opening the queue also posts anything that's due.
        await runDueShares(siteOrigin(req)).catch((err: unknown) => console.error('✗ social queue', err));
        return listShares();
      }
      if (id === 'status' && method === 'GET') return socialStatus();
      if (!id && method === 'POST') return addShares(caller, body);
      if (id && sub === 'send' && method === 'POST') return sendShareNow(id, siteOrigin(req));
      if (id && !sub && method === 'PUT') return updateShare(id, body);
      if (id && !sub && method === 'DELETE') return deleteShare(id);
      break;

    case 'media':
      if (id === 'upload-url' && method === 'POST') return uploadTicket(body);
      if (!id && method === 'GET') return listMedia(req.query);
      if (!id && method === 'POST') return registerMedia(caller, body);
      if (id && method === 'GET') return getMedia(id);
      if (id && method === 'PUT') return updateMedia(caller, id, body);
      if (id && method === 'DELETE') return deleteMedia(caller, id).then(() => ({ ok: true }));
      break;
  }
  throw new HttpError(404, 'Not found');
}

export async function handleAdmin(req: ApiRequest, res: ApiResponse, path: string): Promise<void> {
  const method = (req.method ?? 'GET').toUpperCase();
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex');
  try {
    const data = await route(req, method, path.split('/').filter(Boolean));
    res.status(200).json(data);
  } catch (err) {
    if (err instanceof HttpError) {
      const code = (err as HttpError & { code?: string }).code;
      return void res.status(err.status).json(code ? { error: err.message, code } : { error: err.message });
    }
    if (isMissingSchema(err)) {
      console.error('Database schema missing: run the latest supabase/migrations file', err);
      return void res.status(503).json({ error: 'The database needs updating: run the latest file in supabase/migrations (003_monetisation.sql).' });
    }
    console.error(`✗ ${method} /api/admin/${path}`, err);
    res.status(500).json({ error: 'Something went wrong. Try again in a moment.' });
  }
}

/** Vercel function entry: /api/admin?path=posts/123 */
export default function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  return handleAdmin(req, res, str(req.query['path'], 300) ?? '');
}
