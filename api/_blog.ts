// Read queries for the public site. Only published posts whose publish date has passed are ever
// returned (that is also how scheduling works). Rows are snake_case; responses use the camelCase
// shapes in src/app/core/models (shared with the Angular app).
import type {
  ArticleData,
  AuthorData,
  CategoryCount,
  CategoryData,
  HomeData,
  InfoPage,
  SearchData,
  SidebarData,
  TagCount,
  TagData,
} from '../src/app/core/models/api.js';
import type { Author, Category, ImageRef, Page, PostDetail, PostSummary, Tag } from '../src/app/core/models/content.js';
import { HttpError } from './_http.js';
import { db } from './_supabase.js';

const PAGE_SIZE = 9;

type Row = Record<string, unknown>;

const CATEGORY_COLS = 'slug, name, description, tone, cover';
const AUTHOR_COLS = 'slug, name, role, bio, avatar, social';
const SUMMARY_COLS = `id, slug, title, excerpt, hero, published_at, read_minutes, video, sponsor,
  category:categories!inner(${CATEGORY_COLS}), author:authors!inner(${AUTHOR_COLS})`;

// ── Row → response transforms ────────────────────────────────────────────────

/** Drops null/undefined so optional fields stay optional (JSON stays small). */
function opt<T>(value: unknown): T | undefined {
  return value === null || value === undefined ? undefined : (value as T);
}

function toCategory(row: Row): Category {
  return {
    slug: row['slug'] as string,
    name: row['name'] as string,
    description: (row['description'] as string) ?? '',
    tone: row['tone'] as Category['tone'],
    cover: opt<ImageRef>(row['cover']),
  };
}

function toAuthor(row: Row): Author {
  return {
    slug: row['slug'] as string,
    name: row['name'] as string,
    role: (row['role'] as string) ?? '',
    bio: (row['bio'] as string) ?? '',
    avatar: (row['avatar'] as ImageRef | null) ?? { src: '', alt: row['name'] as string },
    social: opt(row['social']),
  };
}

function toSummary(row: Row): PostSummary {
  return {
    id: row['id'] as string,
    slug: row['slug'] as string,
    title: row['title'] as string,
    excerpt: (row['excerpt'] as string) ?? '',
    hero: row['hero'] as ImageRef,
    category: toCategory(row['category'] as Row),
    author: toAuthor(row['author'] as Row),
    publishedAt: row['published_at'] as string,
    readMinutes: (row['read_minutes'] as number) ?? 1,
    video: opt(row['video']),
    sponsor: opt(row['sponsor']),
  };
}

function toDetail(row: Row): PostDetail {
  const tags = ((row['post_tags'] as Row[] | null) ?? [])
    .map((pt) => pt['tag'] as Row | null)
    .filter((t): t is Row => !!t)
    .map((t) => ({ slug: t['slug'] as string, name: t['name'] as string }));
  return {
    ...toSummary(row),
    subtitle: (row['subtitle'] as string) ?? '',
    tags,
    updatedAt: row['updated_at'] as string,
    blocks: (row['blocks'] as PostDetail['blocks']) ?? [],
    seo: opt(row['seo']),
    ads: opt(row['ads']),
  };
}

// ── Query helpers ────────────────────────────────────────────────────────────

const now = () => new Date().toISOString();

function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data;
}

/** Published posts, newest first, with relations. */
function published(cols = SUMMARY_COLS, count = false) {
  return db()
    .from('posts')
    .select(cols, count ? { count: 'exact' } : undefined)
    .eq('status', 'published')
    .lte('published_at', now());
}

type PostQuery = ReturnType<typeof published>;

async function list(query: PostQuery, limit: number): Promise<PostSummary[]> {
  const rows = check(await query.order('published_at', { ascending: false }).limit(limit)) as unknown as Row[];
  return rows.map(toSummary);
}

async function paginate(query: PostQuery, page: number): Promise<Page<PostSummary>> {
  const from = (page - 1) * PAGE_SIZE;
  const result = await query.order('published_at', { ascending: false }).range(from, from + PAGE_SIZE - 1);
  // Past the last page PostgREST answers 416 (PGRST103). That page doesn't exist: a 404, so crawlers
  // following old ?page= links don't index empty pages.
  if (result.error && (result.error as { code?: string }).code === 'PGRST103') throw new HttpError(404, 'Not found');
  const rows = check(result) as unknown as Row[];
  const total = result.count ?? rows.length;
  return {
    items: rows.map(toSummary),
    page,
    pageCount: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    total,
  };
}

// ── Public reads ─────────────────────────────────────────────────────────────

export async function getCategories(): Promise<Category[]> {
  const rows = check(await db().from('categories').select(CATEGORY_COLS).order('sort_order').order('name')) as Row[];
  return rows.map(toCategory);
}

export async function getCategoryCounts(): Promise<CategoryCount[]> {
  const [categories, rows] = await Promise.all([
    getCategories(),
    published('category:categories!inner(slug)').then((r) => check(r) as unknown as Row[]),
  ]);
  const counts = new Map<string, number>();
  for (const r of rows) {
    const slug = (r['category'] as Row)['slug'] as string;
    counts.set(slug, (counts.get(slug) ?? 0) + 1);
  }
  return categories.map((c) => ({ ...c, count: counts.get(c.slug) ?? 0 }));
}

export async function getTagCounts(limit = 12): Promise<TagCount[]> {
  const rows = check(
    await db()
      .from('post_tags')
      .select('tag:tags!inner(slug, name), post:posts!inner(status, published_at)')
      .eq('post.status', 'published')
      .lte('post.published_at', now()),
  ) as unknown as Row[];
  const counts = new Map<string, TagCount>();
  for (const r of rows) {
    const tag = r['tag'] as Row;
    const slug = tag['slug'] as string;
    const entry = counts.get(slug) ?? { slug, name: tag['name'] as string, count: 0 };
    entry.count++;
    counts.set(slug, entry);
  }
  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).slice(0, limit);
}

export async function getHome(page: number): Promise<HomeData> {
  const [featuredRow] = await list(published().order('featured', { ascending: false }), 1);
  const featured = featuredRow ?? null;
  const notFeatured = (q: PostQuery) => (featured ? q.neq('id', featured.id) : q);

  const [trendingRows, latest, editorsPicks, videos, categories] = await Promise.all([
    check(await notFeatured(published()).order('views', { ascending: false }).limit(3)) as unknown as Row[],
    paginate(notFeatured(published(SUMMARY_COLS, true)).is('video', null), page),
    list(notFeatured(published()).eq('editors_pick', true), 4),
    list(published().not('video', 'is', null), 4),
    getCategoryCounts(),
  ]);

  return { featured, trending: trendingRows.map(toSummary), latest, editorsPicks, videos, categories };
}

export async function getSidebar(): Promise<SidebarData> {
  const [popular, categories, tags] = await Promise.all([
    published()
      .order('views', { ascending: false })
      .limit(5)
      .then((r) => (check(r) as unknown as Row[]).map(toSummary)),
    getCategoryCounts(),
    getTagCounts(),
  ]);
  return { popular, categories, tags };
}

export async function getArticle(slug: string): Promise<ArticleData | null> {
  const row = check(
    await published(`${SUMMARY_COLS}, subtitle, updated_at, blocks, seo, ads, category_id, post_tags(tag:tags(slug, name))`)
      .eq('slug', slug)
      .maybeSingle(),
  ) as unknown as Row | null;
  if (!row) return null;

  const post = toDetail(row);
  const [sameCategory, newest, previous, next] = await Promise.all([
    list(published().eq('category_id', row['category_id'] as string).neq('id', post.id), 3),
    list(published().neq('id', post.id), 6),
    published()
      .lt('published_at', post.publishedAt)
      .order('published_at', { ascending: false })
      .limit(1)
      .then((r) => (check(r) as unknown as Row[]).map(toSummary)[0] ?? null),
    published()
      .gt('published_at', post.publishedAt)
      .order('published_at', { ascending: true })
      .limit(1)
      .then((r) => (check(r) as unknown as Row[]).map(toSummary)[0] ?? null),
  ]);

  // Same category first, topped up with the newest posts.
  const related = [...sameCategory, ...newest.filter((p) => !sameCategory.some((s) => s.id === p.id))].slice(0, 3);
  return { post, related, previous, next };
}

export async function getCategoryPage(slug: string, page: number): Promise<CategoryData | null> {
  const row = check(await db().from('categories').select(`id, ${CATEGORY_COLS}`).eq('slug', slug).maybeSingle()) as Row | null;
  if (!row) return null;
  const posts = await paginate(published(SUMMARY_COLS, true).eq('category_id', row['id'] as string), page);
  return { category: toCategory(row), posts };
}

export async function getTagPage(slug: string, page: number): Promise<TagData | null> {
  const tag = check(await db().from('tags').select('id, slug, name').eq('slug', slug).maybeSingle()) as Row | null;
  if (!tag) return null;
  const tagId = tag['id'] as string;

  const posts = await paginate(published(`${SUMMARY_COLS}, pt:post_tags!inner(tag_id)`, true).eq('pt.tag_id', tagId), page);
  if (!posts.total) return null;

  // Tags that appear on the same posts, most shared first.
  const postIds = (check(await db().from('post_tags').select('post_id').eq('tag_id', tagId).limit(500)) as Row[]).map(
    (r) => r['post_id'] as string,
  );
  const siblings = check(
    await db().from('post_tags').select('tag:tags!inner(slug, name)').in('post_id', postIds).neq('tag_id', tagId),
  ) as unknown as Row[];
  const counts = new Map<string, TagCount>();
  for (const s of siblings) {
    const t = s['tag'] as Row;
    const key = t['slug'] as string;
    const entry = counts.get(key) ?? { slug: key, name: t['name'] as string, count: 0 };
    entry.count++;
    counts.set(key, entry);
  }
  const related: Tag[] = [...counts.values()]
    .sort((a, b) => b.count - a.count)
    .slice(0, 8)
    .map(({ slug: s, name }) => ({ slug: s, name }));

  return { tag: { slug: tag['slug'] as string, name: tag['name'] as string }, posts, related };
}

export async function getAuthorPage(slug: string, page: number): Promise<AuthorData | null> {
  const row = check(await db().from('authors').select(`id, ${AUTHOR_COLS}`).eq('slug', slug).maybeSingle()) as Row | null;
  if (!row) return null;
  const authorId = row['id'] as string;
  const [posts, viewRows] = await Promise.all([
    paginate(published(SUMMARY_COLS, true).eq('author_id', authorId), page),
    published('views').eq('author_id', authorId).then((r) => check(r) as unknown as Row[]),
  ]);
  const reads = viewRows.reduce((sum, r) => sum + Number(r['views'] ?? 0), 0);
  return { author: toAuthor(row), stats: { posts: posts.total, reads }, posts };
}

export async function search(query: string, categorySlug: string | null, page: number): Promise<SearchData> {
  let q = published(SUMMARY_COLS, true).textSearch('search', query, { type: 'websearch', config: 'english' });
  if (categorySlug) q = q.eq('category.slug', categorySlug);
  return { query, category: categorySlug, posts: await paginate(q, page) };
}

export async function getInfoPage(slug: string): Promise<InfoPage | null> {
  const row = check(
    await db()
      .from('pages')
      .select('slug, title, eyebrow, intro, description, blocks, updated_at')
      .eq('slug', slug)
      .eq('status', 'published')
      .maybeSingle(),
  ) as Row | null;
  if (!row) return null;
  return {
    slug: row['slug'] as string,
    title: row['title'] as string,
    eyebrow: (row['eyebrow'] as string) ?? '',
    intro: (row['intro'] as string) ?? '',
    description: (row['description'] as string) ?? '',
    blocks: (row['blocks'] as InfoPage['blocks']) ?? [],
    updatedAt: row['updated_at'] as string,
  };
}

// ── Lists for sitemap and RSS ────────────────────────────────────────────────

export interface FeedPost {
  slug: string;
  title: string;
  excerpt: string;
  publishedAt: string;
  updatedAt: string;
  hero: ImageRef;
  author: string;
  category: string;
}

export async function getFeedPosts(limit: number): Promise<FeedPost[]> {
  const rows = check(
    await published('slug, title, excerpt, published_at, updated_at, hero, author:authors!inner(name), category:categories!inner(name)')
      .order('published_at', { ascending: false })
      .limit(limit),
  ) as unknown as Row[];
  return rows.map((r) => ({
    slug: r['slug'] as string,
    title: r['title'] as string,
    excerpt: (r['excerpt'] as string) ?? '',
    publishedAt: r['published_at'] as string,
    updatedAt: r['updated_at'] as string,
    hero: r['hero'] as ImageRef,
    author: (r['author'] as Row)['name'] as string,
    category: (r['category'] as Row)['name'] as string,
  }));
}

export async function getSitemapSlugs(): Promise<{ authors: string[]; tags: string[]; pages: { slug: string; updatedAt: string }[] }> {
  const [authors, tags, pages] = await Promise.all([
    db().from('authors').select('slug').then((r) => (check(r) as Row[]).map((a) => a['slug'] as string)),
    // Thin tag pages (one post) are noindex, so they stay out of the sitemap too.
    getTagCounts(1000).then((t) => t.filter((x) => x.count >= 2).map((x) => x.slug)),
    db()
      .from('pages')
      .select('slug, updated_at')
      .eq('status', 'published')
      .then((r) => (check(r) as Row[]).map((p) => ({ slug: p['slug'] as string, updatedAt: p['updated_at'] as string }))),
  ]);
  return { authors, tags, pages };
}
