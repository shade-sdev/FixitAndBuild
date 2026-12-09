// Backoffice posts: list, load, save, bulk actions, permanent delete.
// Every save re-validates the body (validateBlocks) and recomputes the search text, read time and
// SEO score, so whatever the browser sends, the public site only ever gets well-formed posts.
import type {
  AdminPost,
  AdminPostList,
  AdminPostRow,
  BulkAction,
  BulkResult,
  PostListFilter,
  PostSort,
  PostStatus,
} from '../src/app/core/models/admin.js';
import { can, postState } from '../src/app/core/models/admin.js';
import type { CategoryTone, ImageRef, PostAds, PostSeo, Sponsor } from '../src/app/core/models/content.js';
import { postSlugChanged } from './_admin-seo.js';
import { publishProblems, safeUrl, seoReport, SLUG_PATTERN, validateBlocks, validateImage } from '../src/app/core/content/post-rules.js';
import { plainText, readMinutes, slugify } from '../src/app/core/content/post-layout.js';
import type { Caller } from './_auth.js';
import { HttpError, str } from './_http.js';
import { db } from './_supabase.js';

type Row = Record<string, unknown>;

const PAGE_SIZE = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(v: unknown): v is string {
  return typeof v === 'string' && UUID.test(v);
}

function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data;
}

const ROW_COLS = `id, slug, title, hero, status, published_at, updated_at, created_at, views, seo_score, video,
  category:categories(slug, name, tone), author:authors(slug, name)`;

const FULL_COLS = `id, slug, title, subtitle, excerpt, status, published_at, updated_at, hero, blocks, featured,
  editors_pick, video, sponsor, seo, ads, views, author_id,
  category:categories(slug), author:authors(slug), post_tags(tag:tags(name))`;

function toRow(row: Row): AdminPostRow {
  const category = row['category'] as Row | null;
  const author = row['author'] as Row | null;
  const status = row['status'] as PostStatus;
  const publishedAt = (row['published_at'] as string | null) ?? null;
  return {
    id: row['id'] as string,
    slug: row['slug'] as string,
    title: row['title'] as string,
    hero: (row['hero'] as ImageRef | null) ?? null,
    category: category
      ? { slug: category['slug'] as string, name: category['name'] as string, tone: category['tone'] as CategoryTone }
      : null,
    author: author ? { slug: author['slug'] as string, name: author['name'] as string } : null,
    status,
    state: postState(status, publishedAt),
    publishedAt,
    updatedAt: row['updated_at'] as string,
    views: Number(row['views'] ?? 0),
    seoScore: (row['seo_score'] as number | null) ?? null,
    video: !!row['video'],
  };
}

function toPost(row: Row): AdminPost {
  const tags = ((row['post_tags'] as Row[] | null) ?? [])
    .map((pt) => (pt['tag'] as Row | null)?.['name'] as string | undefined)
    .filter((t): t is string => !!t);
  const video = row['video'] as { duration?: string } | null;
  return {
    id: row['id'] as string,
    slug: row['slug'] as string,
    title: row['title'] as string,
    subtitle: (row['subtitle'] as string) ?? '',
    excerpt: (row['excerpt'] as string) ?? '',
    categorySlug: ((row['category'] as Row | null)?.['slug'] as string) ?? '',
    authorSlug: ((row['author'] as Row | null)?.['slug'] as string) ?? '',
    tags,
    status: row['status'] as PostStatus,
    publishedAt: (row['published_at'] as string | null) ?? null,
    hero: (row['hero'] as ImageRef | null) ?? null,
    blocks: (row['blocks'] as AdminPost['blocks']) ?? [],
    featured: !!row['featured'],
    editorsPick: !!row['editors_pick'],
    videoDuration: video?.duration ?? '',
    sponsor: (row['sponsor'] as Sponsor | null) ?? null,
    seo: (row['seo'] as PostSeo | null) ?? {},
    ads: (row['ads'] as PostAds | null) ?? {},
    updatedAt: row['updated_at'] as string,
    views: Number(row['views'] ?? 0),
  };
}

// ── List ─────────────────────────────────────────────────────────────────────

const FILTERS: readonly PostListFilter[] = ['all', 'published', 'scheduled', 'draft', 'review', 'trash'];
const SORTS: readonly PostSort[] = ['newest', 'updated', 'views', 'seo'];

/** PostgREST conditions for each status tab ("scheduled" = published with a future date). */
function filterConditions(filter: PostListFilter, nowIso: string): [string, string, string][] {
  switch (filter) {
    case 'published':
      return [['status', 'eq', 'published'], ['published_at', 'lte', nowIso]];
    case 'scheduled':
      return [['status', 'eq', 'published'], ['published_at', 'gt', nowIso]];
    case 'draft':
    case 'review':
    case 'trash':
      return [['status', 'eq', filter]];
    default:
      return [['status', 'neq', 'trash']];
  }
}

function applyFilter<Q extends { filter(column: string, operator: string, value: unknown): Q }>(
  query: Q,
  filter: PostListFilter,
  nowIso: string,
): Q {
  return filterConditions(filter, nowIso).reduce((q, [c, op, v]) => q.filter(c, op, v), query);
}

async function idBySlug(table: 'categories' | 'authors', slug: string): Promise<string | null> {
  const row = check(await db().from(table).select('id').eq('slug', slug).maybeSingle()) as Row | null;
  return (row?.['id'] as string | undefined) ?? null;
}

/** Posts saved before SEO scores existed (e.g. seeded ones) get scored the first time the list loads. */
async function backfillScores(): Promise<void> {
  const rows = check(
    await db()
      .from('posts')
      .select('id, title, slug, excerpt, hero, blocks, seo, category:categories(slug)')
      .is('seo_score', null)
      .limit(100),
  ) as unknown as Row[];
  await Promise.all(
    rows.map((r) =>
      db()
        .from('posts')
        .update({
          seo_score: seoReport({
            title: r['title'] as string,
            slug: r['slug'] as string,
            excerpt: (r['excerpt'] as string) ?? '',
            categorySlug: ((r['category'] as Row | null)?.['slug'] as string) ?? '',
            hero: (r['hero'] as ImageRef | null) ?? null,
            blocks: validateBlocks(r['blocks']).blocks,
            seo: (r['seo'] as PostSeo | null) ?? {},
          }).score,
        })
        .eq('id', r['id'] as string),
    ),
  );
}

export async function listPosts(query: Record<string, unknown>): Promise<AdminPostList> {
  await backfillScores();
  const filter = FILTERS.find((f) => f === str(query['status'])) ?? 'all';
  const sort = SORTS.find((s) => s === str(query['sort'])) ?? 'newest';
  const page = Math.max(1, Math.min(1000, Number(str(query['page'])) || 1));
  const nowIso = new Date().toISOString();

  let q = applyFilter(db().from('posts').select(ROW_COLS, { count: 'exact' }), filter, nowIso);

  const search = str(query['q'], 100)?.replace(/[%,()*\\"]/g, ' ').trim();
  if (search) q = q.or(`title.ilike.%${search}%,slug.ilike.%${search}%`);
  const category = str(query['category'], 80);
  if (category) q = q.eq('category_id', (await idBySlug('categories', category)) ?? '00000000-0000-0000-0000-000000000000');
  const author = str(query['author'], 80);
  if (author) q = q.eq('author_id', (await idBySlug('authors', author)) ?? '00000000-0000-0000-0000-000000000000');
  if (str(query['video']) === '1') q = q.not('video', 'is', null);
  const days = Number(str(query['days']));
  if ([7, 30, 90, 365].includes(days)) q = q.gte('updated_at', new Date(Date.now() - days * 864e5).toISOString());

  q =
    sort === 'views'
      ? q.order('views', { ascending: false })
      : sort === 'seo'
        ? q.order('seo_score', { ascending: true, nullsFirst: false })
        : sort === 'updated'
          ? q.order('updated_at', { ascending: false })
          : q.order('created_at', { ascending: false });

  const from = (page - 1) * PAGE_SIZE;
  const result = await q.order('id').range(from, from + PAGE_SIZE - 1);
  const pastEnd = (result.error as { code?: string } | null)?.code === 'PGRST103';
  if (result.error && !pastEnd) throw result.error;
  const rows = pastEnd ? [] : ((result.data ?? []) as unknown as Row[]);

  const counts = await Promise.all(
    FILTERS.map(async (f) => {
      const r = await applyFilter(db().from('posts').select('id', { count: 'exact', head: true }), f, nowIso);
      if (r.error) throw r.error;
      return [f, r.count ?? 0] as const;
    }),
  );

  const total = pastEnd ? 0 : (result.count ?? rows.length);
  return {
    items: rows.map(toRow),
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    total,
    counts: Object.fromEntries(counts) as AdminPostList['counts'],
  };
}

// ── Load ─────────────────────────────────────────────────────────────────────

async function loadRow(id: string): Promise<Row> {
  if (!isUuid(id)) throw new HttpError(404, 'Post not found.');
  const row = check(await db().from('posts').select(FULL_COLS).eq('id', id).maybeSingle()) as Row | null;
  if (!row) throw new HttpError(404, 'Post not found.');
  return row;
}

export async function getPost(id: string): Promise<AdminPost> {
  return toPost(await loadRow(id));
}

// ── Permissions ──────────────────────────────────────────────────────────────

/** Authors may edit their own posts until they're published; editors and admins edit anything. */
function assertCanEdit(caller: Caller, row: Row): void {
  if (can(caller.role, 'posts.editAny')) return;
  if (row['author_id'] !== caller.authorId) throw new HttpError(403, 'You can only edit your own posts.');
  if (!['draft', 'review'].includes(row['status'] as string)) {
    throw new HttpError(403, 'This post is live. Ask an editor to change it.');
  }
}

// ── Save ─────────────────────────────────────────────────────────────────────

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const STATUSES: readonly PostStatus[] = ['draft', 'review', 'published', 'archived', 'trash'];

function parseSeo(v: unknown): PostSeo {
  if (!isObj(v)) return {};
  const seo: PostSeo = {};
  const title = text(v['title'], 120);
  const description = text(v['description'], 320);
  const keyword = text(v['focusKeyword'], 80);
  const og = safeUrl(v['ogImage']);
  if (title) seo.title = title;
  if (description) seo.description = description;
  if (keyword) seo.focusKeyword = keyword;
  if (og) seo.ogImage = og;
  if (v['schemaType'] === 'HowTo' || v['schemaType'] === 'Review') seo.schemaType = v['schemaType'];
  return seo;
}

function parseAds(v: unknown): PostAds {
  if (!isObj(v)) return {};
  const ads: PostAds = {};
  if (v['disabled'] === true) ads.disabled = true;
  const n = Number(v['inArticle']);
  if (Number.isInteger(n) && n >= 0 && n <= 6) ads.inArticle = n;
  return ads;
}

function parseSponsor(v: unknown): Sponsor | null {
  if (!isObj(v)) return null;
  const name = text(v['name'], 120);
  const url = safeUrl(v['url']);
  return name && url ? { name, url } : null;
}

async function tagIds(names: string[]): Promise<string[]> {
  const tags = [...new Map(names.map((n) => [slugify(n), n.trim().slice(0, 60)] as const)).entries()]
    .filter(([slug, name]) => slug && name)
    .slice(0, 20)
    .map(([slug, name]) => ({ slug, name }));
  if (!tags.length) return [];
  check(await db().from('tags').upsert(tags, { onConflict: 'slug', ignoreDuplicates: true }));
  const rows = check(await db().from('tags').select('id').in('slug', tags.map((t) => t.slug))) as Row[];
  return rows.map((r) => r['id'] as string);
}

function conflict(): HttpError {
  const err = new HttpError(409, 'Someone else saved this post since you opened it. Reload to see their changes.');
  (err as HttpError & { code?: string }).code = 'conflict';
  return err;
}

/** Create (id null) or update a post. Returns the saved post as the editor should now show it. */
export async function savePost(caller: Caller, id: string | null, body: unknown): Promise<AdminPost> {
  if (!isObj(body)) throw new HttpError(400, 'Invalid post.');
  const existing = id ? await loadRow(id) : null;
  if (existing) assertCanEdit(caller, existing);
  if (existing && body['updatedAt'] !== existing['updated_at']) throw conflict();

  // Drafts keep their finished blocks and skip half-written ones (a block just added is empty), so
  // autosave never stalls; the editor still holds the unfinished block. Going live needs every block valid.
  const { blocks, errors } = validateBlocks(body['blocks']);

  const title = text(body['title'], 200);
  const slug = text(body['slug'], 100) || slugify(title);
  if (!SLUG_PATTERN.test(slug)) throw new HttpError(422, 'The URL slug can only use lowercase letters, numbers and hyphens.');
  const excerpt = text(body['excerpt'], 400);
  const categorySlug = text(body['categorySlug'], 80);
  const hero = validateImage(body['hero']);
  const seo = parseSeo(body['seo']);

  let status = STATUSES.find((s) => s === body['status']) ?? 'draft';
  const publishing = status === 'published' || status === 'archived';
  if (publishing && errors.length) throw new HttpError(422, errors.slice(0, 5).join(' '));
  if (publishing && !can(caller.role, 'posts.publish')) {
    throw new HttpError(403, 'Only editors and admins can publish. Submit the post for review instead.');
  }
  if (status === 'trash') status = existing ? (existing['status'] as PostStatus) : 'draft'; // trash via bulk only

  let publishedAt: string | null = null;
  if (typeof body['publishedAt'] === 'string' && !Number.isNaN(Date.parse(body['publishedAt']))) {
    publishedAt = new Date(body['publishedAt']).toISOString();
  } else if (existing) {
    publishedAt = (existing['published_at'] as string | null) ?? null;
  }
  if (status === 'published') {
    const problems = publishProblems({ title, slug, excerpt, categorySlug, hero, blocks });
    if (problems.length) throw new HttpError(422, `Not ready to publish: ${problems.join(' ')}`);
    publishedAt ??= new Date().toISOString();
  }

  const categoryId = categorySlug ? await idBySlug('categories', categorySlug) : null;
  if (!categoryId) throw new HttpError(422, 'Choose a category.');

  // Authors always write as themselves; editors pick any byline.
  let authorId: string | null;
  if (can(caller.role, 'posts.editAny')) {
    authorId = (await idBySlug('authors', text(body['authorSlug'], 80))) ?? caller.authorId;
  } else {
    authorId = existing ? (existing['author_id'] as string) : caller.authorId;
  }
  if (!authorId) {
    throw new HttpError(422, 'Choose an author. (Your account isn’t linked to an author profile yet: an admin can link it on the Users page.)');
  }

  const editorial = can(caller.role, 'posts.editAny');
  const duration = text(body['videoDuration'], 10);
  const record: Row = {
    slug,
    title: title || 'Untitled',
    subtitle: text(body['subtitle'], 400),
    excerpt,
    category_id: categoryId,
    author_id: authorId,
    status,
    published_at: publishedAt,
    hero,
    blocks,
    body_text: plainText(blocks),
    read_minutes: readMinutes(blocks),
    video: duration ? { duration } : null,
    seo,
    ads: parseAds(body['ads']),
    seo_score: seoReport({ title, slug, excerpt, categorySlug, hero, blocks, seo }).score,
    trashed_at: null,
    // Home-page placement and sponsorship are editorial decisions.
    ...(editorial
      ? { featured: body['featured'] === true, editors_pick: body['editorsPick'] === true, sponsor: parseSponsor(body['sponsor']) }
      : {}),
  };

  let saved: Row;
  if (existing) {
    const result = await db()
      .from('posts')
      .update(record)
      .eq('id', existing['id'] as string)
      .eq('updated_at', existing['updated_at'] as string) // lost the race with another save → no row
      .select('id')
      .maybeSingle();
    if (result.error) throw slugTaken(result.error);
    if (!result.data) throw conflict();
    saved = result.data as Row;
  } else {
    const result = await db()
      .from('posts')
      .insert({ ...record, created_by: caller.id })
      .select('id')
      .single();
    if (result.error) throw slugTaken(result.error);
    saved = result.data as Row;
  }

  const postId = saved['id'] as string;
  // A live post moved: keep its old address working (and its search ranking) with a 301.
  if (existing && existing['slug'] !== slug && existing['status'] === 'published' && existing['published_at'] && Date.parse(existing['published_at'] as string) <= Date.now()) {
    await postSlugChanged(existing['slug'] as string, slug);
  }
  if (Array.isArray(body['tags'])) {
    const ids = await tagIds(body['tags'].filter((t): t is string => typeof t === 'string'));
    check(await db().from('post_tags').delete().eq('post_id', postId));
    if (ids.length) check(await db().from('post_tags').insert(ids.map((tag_id) => ({ post_id: postId, tag_id }))));
  }
  return getPost(postId);
}

function slugTaken(err: unknown): unknown {
  return (err as { code?: string }).code === '23505' ? new HttpError(409, 'Another post already uses this URL slug.') : err;
}

// ── Bulk actions ─────────────────────────────────────────────────────────────

const ACTIONS: readonly BulkAction[] = ['publish', 'draft', 'trash', 'restore', 'delete', 'category'];

export async function bulkPosts(caller: Caller, body: unknown): Promise<BulkResult> {
  if (!isObj(body)) throw new HttpError(400, 'Invalid request.');
  const action = ACTIONS.find((a) => a === body['action']);
  const ids = Array.isArray(body['ids']) ? body['ids'].filter(isUuid).slice(0, 200) : [];
  if (!action || !ids.length) throw new HttpError(400, 'Choose posts and an action.');

  const rows = check(
    await db()
      .from('posts')
      .select('id, title, slug, excerpt, status, published_at, hero, blocks, author_id, category:categories(slug)')
      .in('id', ids),
  ) as unknown as Row[];

  let categoryId: string | null = null;
  if (action === 'category') {
    categoryId = await idBySlug('categories', text(body['categorySlug'], 80));
    if (!categoryId) throw new HttpError(422, 'Choose a category.');
  }

  const result: BulkResult = { done: 0, skipped: [] };
  const skip = (row: Row, reason: string) => result.skipped.push({ id: row['id'] as string, title: row['title'] as string, reason });
  const own = (row: Row) => row['author_id'] === caller.authorId && ['draft', 'review'].includes(row['status'] as string);

  for (const row of rows) {
    const id = row['id'] as string;
    const status = row['status'] as PostStatus;
    let update: Row | null = null;

    switch (action) {
      case 'publish': {
        if (!can(caller.role, 'posts.publish')) { skip(row, 'Only editors and admins can publish.'); break; }
        if (status === 'published') { skip(row, 'Already published.'); break; }
        if (status === 'trash') { skip(row, 'Restore it from the trash first.'); break; }
        const problems = publishProblems({
          title: row['title'] as string,
          slug: row['slug'] as string,
          excerpt: (row['excerpt'] as string) ?? '',
          categorySlug: ((row['category'] as Row | null)?.['slug'] as string) ?? '',
          hero: (row['hero'] as ImageRef | null) ?? null,
          blocks: validateBlocks(row['blocks']).blocks,
        });
        if (problems.length) { skip(row, problems.join(' ')); break; }
        update = { status: 'published', published_at: (row['published_at'] as string | null) ?? new Date().toISOString() };
        break;
      }
      case 'draft':
        if (!can(caller.role, 'posts.publish')) { skip(row, 'Only editors and admins can unpublish.'); break; }
        if (status === 'trash') { skip(row, 'Restore it from the trash first.'); break; }
        update = { status: 'draft' };
        break;
      case 'trash':
        if (!can(caller.role, 'posts.deleteAny') && !own(row)) { skip(row, 'You can only trash your own drafts.'); break; }
        if (status === 'trash') { skip(row, 'Already in the trash.'); break; }
        update = { status: 'trash', trashed_at: new Date().toISOString() };
        break;
      case 'restore':
        if (status !== 'trash') { skip(row, 'Not in the trash.'); break; }
        if (!can(caller.role, 'posts.deleteAny') && row['author_id'] !== caller.authorId) { skip(row, 'Not your post.'); break; }
        update = { status: 'draft', trashed_at: null };
        break;
      case 'delete':
        if (!can(caller.role, 'posts.deleteAny')) { skip(row, 'Only editors and admins can delete permanently.'); break; }
        if (status !== 'trash') { skip(row, 'Move it to the trash first.'); break; }
        check(await db().from('posts').delete().eq('id', id));
        result.done++;
        break;
      case 'category':
        if (!can(caller.role, 'posts.editAny')) { skip(row, 'Only editors and admins can recategorise posts.'); break; }
        update = { category_id: categoryId };
        break;
    }

    if (update) {
      check(await db().from('posts').update(update).eq('id', id));
      result.done++;
    }
  }
  return result;
}
