// Backoffice categories, tags and author bylines.
import type { AdminAuthor, AdminAuthorInput, AdminCategory, AdminTag, AuthorNetwork, AuthorSocial } from '../src/app/core/models/admin.js';
import type { CategoryTone, ImageRef } from '../src/app/core/models/content.js';
import { SLUG_PATTERN, validateImage } from '../src/app/core/content/post-rules.js';
import { slugify } from '../src/app/core/content/post-layout.js';
import { isUuid } from './_admin-posts.js';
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

/** Post counts per category/tag/author id, trash excluded. */
async function postCounts(column: 'category_id' | 'author_id'): Promise<Map<string, number>> {
  const rows = check(await db().from('posts').select(column).neq('status', 'trash')) as unknown as Row[];
  const counts = new Map<string, number>();
  for (const r of rows) counts.set(r[column] as string, (counts.get(r[column] as string) ?? 0) + 1);
  return counts;
}

function uniqueViolation(err: unknown, what: string): unknown {
  return (err as { code?: string }).code === '23505' ? new HttpError(409, `Another ${what} already uses this slug.`) : err;
}

// ── Categories ───────────────────────────────────────────────────────────────

const TONES: readonly CategoryTone[] = ['diy', 'home', 'tech', 'tools', 'build', 'guides'];

export async function listCategories(): Promise<AdminCategory[]> {
  const [rows, counts] = await Promise.all([
    db().from('categories').select('id, slug, name, description, tone, cover, sort_order').order('sort_order').order('name'),
    postCounts('category_id'),
  ]);
  return (check(rows) as Row[]).map((r) => ({
    id: r['id'] as string,
    slug: r['slug'] as string,
    name: r['name'] as string,
    description: (r['description'] as string) ?? '',
    tone: r['tone'] as CategoryTone,
    cover: (r['cover'] as ImageRef | null) ?? null,
    sortOrder: (r['sort_order'] as number) ?? 0,
    posts: counts.get(r['id'] as string) ?? 0,
  }));
}

function parseCategory(body: unknown): Row {
  if (!isObj(body)) throw new HttpError(400, 'Invalid category.');
  const name = text(body['name'], 80);
  if (!name) throw new HttpError(422, 'Enter a name.');
  const slug = text(body['slug'], 80) || slugify(name);
  if (!SLUG_PATTERN.test(slug)) throw new HttpError(422, 'The slug can only use lowercase letters, numbers and hyphens.');
  return {
    name,
    slug,
    description: text(body['description'], 300),
    tone: TONES.find((t) => t === body['tone']) ?? 'guides',
    cover: validateImage(body['cover']),
  };
}

export async function saveCategory(id: string | null, body: unknown): Promise<AdminCategory[]> {
  const record = parseCategory(body);
  if (id) {
    if (!isUuid(id)) throw new HttpError(404, 'Category not found.');
    const r = await db().from('categories').update(record).eq('id', id).select('id').maybeSingle();
    if (r.error) throw uniqueViolation(r.error, 'category');
    if (!r.data) throw new HttpError(404, 'Category not found.');
  } else {
    const last = check(await db().from('categories').select('sort_order').order('sort_order', { ascending: false }).limit(1)) as Row[];
    const r = await db().from('categories').insert({ ...record, sort_order: ((last[0]?.['sort_order'] as number) ?? 0) + 1 });
    if (r.error) throw uniqueViolation(r.error, 'category');
  }
  return listCategories();
}

export async function deleteCategory(id: string): Promise<AdminCategory[]> {
  if (!isUuid(id)) throw new HttpError(404, 'Category not found.');
  const { count, error } = await db().from('posts').select('id', { count: 'exact', head: true }).eq('category_id', id);
  if (error) throw error;
  if (count) throw new HttpError(409, `${count} ${count === 1 ? 'post uses' : 'posts use'} this category (trash included). Move them first.`);
  check(await db().from('categories').delete().eq('id', id));
  return listCategories();
}

export async function reorderCategories(body: unknown): Promise<AdminCategory[]> {
  const ids = isObj(body) && Array.isArray(body['ids']) ? body['ids'].filter(isUuid).slice(0, 100) : [];
  if (!ids.length) throw new HttpError(400, 'Invalid order.');
  await Promise.all(ids.map((id, i) => db().from('categories').update({ sort_order: i + 1 }).eq('id', id)));
  return listCategories();
}

// ── Tags ─────────────────────────────────────────────────────────────────────

export async function listTags(): Promise<AdminTag[]> {
  const [tags, links, live] = await Promise.all([
    db().from('tags').select('id, slug, name').order('name'),
    db().from('post_tags').select('tag_id, post_id'),
    db().from('posts').select('id').neq('status', 'trash'),
  ]);
  const liveIds = new Set((check(live) as Row[]).map((r) => r['id'] as string));
  const counts = new Map<string, number>();
  for (const l of check(links) as Row[]) {
    if (liveIds.has(l['post_id'] as string)) counts.set(l['tag_id'] as string, (counts.get(l['tag_id'] as string) ?? 0) + 1);
  }
  return (check(tags) as Row[]).map((t) => ({
    id: t['id'] as string,
    slug: t['slug'] as string,
    name: t['name'] as string,
    posts: counts.get(t['id'] as string) ?? 0,
  }));
}

export async function saveTag(id: string | null, body: unknown): Promise<AdminTag[]> {
  if (!isObj(body)) throw new HttpError(400, 'Invalid tag.');
  const name = text(body['name'], 60);
  if (!name) throw new HttpError(422, 'Enter a name.');
  const slug = text(body['slug'], 60) || slugify(name);
  if (!SLUG_PATTERN.test(slug)) throw new HttpError(422, 'The slug can only use lowercase letters, numbers and hyphens.');
  if (id && !isUuid(id)) throw new HttpError(404, 'Tag not found.');
  const r = id ? await db().from('tags').update({ name, slug }).eq('id', id) : await db().from('tags').insert({ name, slug });
  if (r.error) throw uniqueViolation(r.error, 'tag');
  return listTags();
}

/** Deletes tags; posts simply lose them. */
export async function deleteTags(body: unknown): Promise<AdminTag[]> {
  const ids = isObj(body) && Array.isArray(body['ids']) ? body['ids'].filter(isUuid) : [];
  if (!ids.length) throw new HttpError(400, 'Choose tags to delete.');
  check(await db().from('tags').delete().in('id', ids));
  return listTags();
}

/** Moves every post from the source tags onto the target tag, then deletes the sources. */
export async function mergeTags(body: unknown): Promise<AdminTag[]> {
  if (!isObj(body) || !isUuid(body['into'])) throw new HttpError(400, 'Choose the tag to keep.');
  const into = body['into'];
  const from = Array.isArray(body['ids']) ? body['ids'].filter(isUuid).filter((id) => id !== into) : [];
  if (!from.length) throw new HttpError(400, 'Choose at least two tags to merge.');
  const links = check(await db().from('post_tags').select('post_id').in('tag_id', from)) as Row[];
  const postIds = [...new Set(links.map((l) => l['post_id'] as string))];
  if (postIds.length) {
    check(
      await db()
        .from('post_tags')
        .upsert(postIds.map((post_id) => ({ post_id, tag_id: into })), { onConflict: 'post_id,tag_id', ignoreDuplicates: true }),
    );
  }
  check(await db().from('tags').delete().in('id', from));
  return listTags();
}

// ── Authors (bylines) ────────────────────────────────────────────────────────

export async function listAuthors(): Promise<AdminAuthor[]> {
  const [authors, counts] = await Promise.all([
    db().from('authors').select('id, slug, name, role, bio, avatar, social').order('name'),
    postCounts('author_id'),
  ]);
  const rows = check(authors) as Row[];
  return rows.map((r) => ({
    id: r['id'] as string,
    slug: r['slug'] as string,
    name: r['name'] as string,
    role: (r['role'] as string) ?? '',
    bio: (r['bio'] as string) ?? '',
    avatar: (r['avatar'] as ImageRef | null) ?? null,
    social: (r['social'] as AuthorSocial | null) ?? {},
    posts: counts.get(r['id'] as string) ?? 0,
  }));
}

const AUTHOR_NETWORKS: readonly AuthorNetwork[] = ['x', 'facebook', 'instagram', 'linkedin', 'youtube', 'website'];

function parseAuthor(body: unknown): AdminAuthorInput {
  if (!isObj(body)) throw new HttpError(400, 'Invalid author profile.');
  const name = text(body['name'], 80);
  if (!name) throw new HttpError(422, 'Enter a name.');
  const slug = text(body['slug'], 80) || slugify(name);
  if (!SLUG_PATTERN.test(slug)) throw new HttpError(422, 'The slug can only use lowercase letters, numbers and hyphens.');

  const role = text(body['role'], 120);
  const bio = text(body['bio'], 2000);
  let avatar: ImageRef | null = null;
  if (body['avatar'] !== null && body['avatar'] !== undefined) {
    avatar = validateImage(body['avatar']);
    if (!avatar) throw new HttpError(422, 'Choose a valid portrait image.');
    if (!avatar.alt) throw new HttpError(422, 'Add alt text to the portrait.');
  }

  const rawSocial = body['social'];
  if (rawSocial !== undefined && rawSocial !== null && !isObj(rawSocial)) {
    throw new HttpError(400, 'Invalid social links.');
  }
  const social: AuthorSocial = {};
  for (const network of AUTHOR_NETWORKS) {
    const value = text(rawSocial?.[network], 500);
    if (!value) continue;
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      throw new HttpError(422, `Enter a valid ${network} URL.`);
    }
    if ((url.protocol !== 'https:' && url.protocol !== 'http:') || !url.hostname) {
      throw new HttpError(422, `Enter a valid ${network} URL.`);
    }
    social[network] = url.toString();
  }

  return { name, slug, role, bio, avatar, social };
}

export async function saveAuthor(id: string | null, body: unknown): Promise<AdminAuthor[]> {
  const record = parseAuthor(body);
  if (id) {
    if (!isUuid(id)) throw new HttpError(404, 'Author not found.');
    const r = await db().from('authors').update(record).eq('id', id).select('id').maybeSingle();
    if (r.error) throw uniqueViolation(r.error, 'author');
    if (!r.data) throw new HttpError(404, 'Author not found.');
  } else {
    const r = await db().from('authors').insert(record);
    if (r.error) throw uniqueViolation(r.error, 'author');
  }
  return listAuthors();
}

export async function deleteAuthor(id: string): Promise<AdminAuthor[]> {
  if (!isUuid(id)) throw new HttpError(404, 'Author not found.');
  const [posts, users] = await Promise.all([
    db().from('posts').select('id', { count: 'exact', head: true }).eq('author_id', id),
    db().from('staff_users').select('id', { count: 'exact', head: true }).eq('author_id', id),
  ]);
  if (posts.error) throw posts.error;
  if (users.error) throw users.error;
  if (posts.count) throw new HttpError(409, 'This profile has posts. Reassign them before deleting it.');
  if (users.count) throw new HttpError(409, 'This profile is assigned to staff accounts. Reassign them before deleting it.');
  const result = await db().from('authors').delete().eq('id', id).select('id').maybeSingle();
  if (result.error) throw result.error;
  if (!result.data) throw new HttpError(404, 'Author not found.');
  return listAuthors();
}

export { postCounts };
