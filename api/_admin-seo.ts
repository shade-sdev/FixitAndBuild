// SEO center: redirects (managed here, applied by server.ts before rendering), and a site-wide
// audit of every post (broken internal links, duplicates, thin content, missing alt text…).
import { postImages, seoReport } from '../src/app/core/content/post-rules.js';
import type { Redirect, SeoAudit, SeoIssue } from '../src/app/core/models/admin.js';
import type { Block, ImageRef, PostSeo } from '../src/app/core/models/content.js';
import { getSettings } from './_settings.js';
import { HttpError } from './_http.js';
import { db, isMissingSchema } from './_supabase.js';

type Row = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isObj = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);

function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data;
}

// ── Redirects ────────────────────────────────────────────────────────────────

/** "/Old-Path/" → "/old-path": what's stored and matched. Null when it isn't a site path. */
export function cleanPath(input: string): string | null {
  let p = input.trim();
  try {
    if (/^https?:\/\//i.test(p)) p = new URL(p).pathname; // pasted a full URL of this site
  } catch {
    return null;
  }
  p = p.split(/[?#]/)[0] ?? '';
  if (!p.startsWith('/') || p.startsWith('//') || /\s/.test(p)) return null;
  p = p.replace(/\/+$/, '') || '/';
  return p.toLowerCase();
}

/** A site path, or an https URL elsewhere. */
function cleanTarget(input: string): string | null {
  const t = input.trim();
  if (/^https:\/\/[^\s]+$/i.test(t)) return t.slice(0, 2000);
  if (/^\/(?!\/)[^\s]*$/.test(t)) return t.slice(0, 2000);
  return null;
}

function toRedirect(r: Row): Redirect {
  return {
    id: r['id'] as string,
    from: r['from_path'] as string,
    to: r['to_path'] as string,
    status: r['status'] as 301 | 302,
    hits: r['hits'] as number,
    lastHitAt: (r['last_hit_at'] as string | null) ?? null,
    createdAt: r['created_at'] as string,
  };
}

export async function listRedirects(): Promise<Redirect[]> {
  const rows = check(await db().from('redirects').select('*').order('created_at', { ascending: false })) as Row[];
  return rows.map(toRedirect);
}

const PROTECTED = /^\/(api|admin)(\/|$)|^\/(robots\.txt|sitemap\.xml|rss\.xml|ads\.txt)$/;

export async function saveRedirect(id: string | null, body: unknown): Promise<Redirect[]> {
  const b = isObj(body) ? body : {};
  const from = cleanPath(typeof b['from'] === 'string' ? b['from'] : '');
  const to = cleanTarget(typeof b['to'] === 'string' ? b['to'] : '');
  if (!from || from === '/') throw new HttpError(400, 'The old address must be a path on this site, like /old-post.');
  if (PROTECTED.test(from)) throw new HttpError(400, 'That address is used by the site itself and can’t be redirected.');
  if (!to) throw new HttpError(400, 'The new address must be a path on this site (/new-post) or a full https:// link.');
  if (cleanPath(to) === from) throw new HttpError(400, 'The old and new addresses are the same.');
  const row = { from_path: from, to_path: to, status: b['status'] === 302 ? 302 : 301 };

  const result = id
    ? UUID.test(id)
      ? await db().from('redirects').update(row).eq('id', id)
      : (() => {
          throw new HttpError(404, 'Not found');
        })()
    : await db().from('redirects').insert(row);
  if (result.error) {
    if ((result.error as { code?: string }).code === '23505') throw new HttpError(409, `${from} already redirects somewhere.`);
    throw result.error;
  }
  table = null;
  return listRedirects();
}

export async function deleteRedirect(id: string): Promise<Redirect[]> {
  if (!UUID.test(id)) throw new HttpError(404, 'Not found');
  check(await db().from('redirects').delete().eq('id', id));
  table = null;
  return listRedirects();
}

/**
 * A published post's slug changed: send the old URL to the new one, repoint redirects that went to
 * the old URL (no chains), and drop any redirect away from the new URL (it would hide the post).
 */
export async function postSlugChanged(oldSlug: string, newSlug: string): Promise<void> {
  const from = `/posts/${oldSlug}`;
  const to = `/posts/${newSlug}`;
  try {
    check(await db().from('redirects').delete().eq('from_path', to));
    check(await db().from('redirects').update({ to_path: to }).eq('to_path', from));
    // Paths are stored lowercase (slugs are too), so replacing by exact match is enough.
    check(await db().from('redirects').delete().eq('from_path', from));
    check(await db().from('redirects').insert({ from_path: from, to_path: to, status: 301 }));
  } catch (err) {
    if (!isMissingSchema(err)) console.error('✗ slug redirect', err);
  }
  table = null;
}

let table: { at: number; map: Map<string, Row> } | null = null;

/** The redirect for a request path, if any (cached for a minute). Records the hit. */
export async function findRedirect(path: string): Promise<{ to: string; status: number } | null> {
  const key = cleanPath(path);
  if (!key || key === '/') return null;
  if (!table || Date.now() - table.at > 60_000) {
    try {
      const rows = check(await db().from('redirects').select('id, from_path, to_path, status')) as Row[];
      table = { at: Date.now(), map: new Map(rows.map((r) => [r['from_path'] as string, r])) };
    } catch (err) {
      if (!isMissingSchema(err)) console.error('✗ redirects', err);
      table = { at: Date.now(), map: new Map() };
    }
  }
  const hit = table.map.get(key);
  if (!hit) return null;
  void db()
    .rpc('record_redirect_hit', { p_id: hit['id'] })
    .then(() => undefined);
  return { to: hit['to_path'] as string, status: hit['status'] as number };
}

// ── Audit ────────────────────────────────────────────────────────────────────

/** Internal post links in a post's text: "[x](/posts/slug)". */
function postLinks(blocks: Block[]): string[] {
  return [...JSON.stringify(blocks).matchAll(/\]\(\/posts\/([a-z0-9-]+)[)#?]/g)].map((m) => m[1]!);
}

export async function seoAudit(): Promise<SeoAudit> {
  const now = new Date().toISOString();
  const [rows, settings, redirects] = await Promise.all([
    db()
      .from('posts')
      .select('id, slug, title, excerpt, status, published_at, hero, blocks, seo, category:categories(slug)')
      .neq('status', 'trash')
      .then(check),
    getSettings(),
    db()
      .from('redirects')
      .select('from_path')
      .then((r) => (r.error ? [] : (r.data as Row[]))),
  ]);
  const posts = (rows as Row[]).map((r) => ({
    id: r['id'] as string,
    slug: r['slug'] as string,
    title: r['title'] as string,
    excerpt: r['excerpt'] as string,
    live: r['status'] === 'published' && !!r['published_at'] && (r['published_at'] as string) <= now,
    published: r['status'] === 'published',
    hero: (r['hero'] as ImageRef | null) ?? null,
    blocks: (r['blocks'] as Block[]) ?? [],
    seo: (r['seo'] as PostSeo | null) ?? {},
    categorySlug: ((r['category'] as Row | null)?.['slug'] as string | undefined) ?? '',
  }));

  const issues: SeoIssue[] = [];
  const ref = (p: (typeof posts)[number]) => ({ id: p.id, title: p.title, slug: p.slug });
  const live = posts.filter((p) => p.live);
  const liveSlugs = new Set(live.map((p) => p.slug));
  const scheduled = new Set(posts.filter((p) => p.published && !p.live).map((p) => p.slug));
  const redirected = new Set(redirects.map((r) => r['from_path'] as string));

  // Per post (published and scheduled ones: drafts are still being written).
  for (const p of posts.filter((x) => x.published)) {
    const report = seoReport(p);
    if (report.score < 60) {
      issues.push({ kind: 'low-score', level: 'warning', message: `SEO score is ${report.score}/100. Open the SEO tab to see what to improve.`, post: ref(p) });
    }
    if (!(p.seo.description || p.excerpt).trim()) {
      issues.push({ kind: 'no-description', level: 'error', message: 'No meta description or excerpt.', post: ref(p) });
    }
    const missingAlt = postImages(p.hero, p.blocks).filter((i) => !i.alt.trim()).length;
    if (missingAlt) {
      issues.push({ kind: 'missing-alt', level: 'error', message: `${missingAlt === 1 ? '1 image has' : `${missingAlt} images have`} no alt text.`, post: ref(p) });
    }
    const count = report.words;
    if (count < 300) {
      issues.push({ kind: 'thin', level: 'warning', message: `Only about ${count} words. Posts under 300 words rarely rank.`, post: ref(p) });
    }
    for (const slug of new Set(postLinks(p.blocks))) {
      if (liveSlugs.has(slug) || redirected.has(`/posts/${slug}`)) continue;
      issues.push({
        kind: 'broken-link',
        level: scheduled.has(slug) ? 'notice' : 'error',
        message: scheduled.has(slug)
          ? `Links to /posts/${slug}, which isn’t live yet (scheduled).`
          : `Links to /posts/${slug}, which doesn’t exist. Fix the link or add a redirect.`,
        post: ref(p),
      });
    }
    if (!p.seo.focusKeyword?.trim()) {
      issues.push({ kind: 'no-keyword', level: 'notice', message: 'No focus keyword set.', post: ref(p) });
    }
  }

  // Duplicates between live posts.
  const dupes = (key: (p: (typeof live)[number]) => string, kind: string, what: string) => {
    const groups = new Map<string, typeof live>();
    for (const p of live) {
      const k = key(p).trim().toLowerCase();
      if (k) groups.set(k, [...(groups.get(k) ?? []), p]);
    }
    for (const group of groups.values()) {
      if (group.length < 2) continue;
      for (const p of group) {
        const others = group.filter((o) => o !== p).map((o) => `“${o.title}”`).join(', ');
        issues.push({ kind, level: 'warning', message: `Same ${what} as ${others}.`, post: ref(p) });
      }
    }
  };
  dupes((p) => p.seo.title || p.title, 'duplicate-title', 'search title');
  dupes((p) => p.seo.description || p.excerpt, 'duplicate-description', 'meta description');

  // Orphans: live posts no other live post links to.
  const linked = new Set(live.flatMap((p) => postLinks(p.blocks).filter((s) => s !== p.slug)));
  if (live.length > 3) {
    for (const p of live.filter((x) => !linked.has(x.slug))) {
      issues.push({ kind: 'orphan', level: 'notice', message: 'No other post links here. Link to it from a related post.', post: ref(p) });
    }
  }

  // Site-wide.
  if (/^\s*disallow:\s*\/\s*$/im.test(settings.robots)) {
    issues.push({ kind: 'robots', level: 'error', message: 'robots.txt has “Disallow: /”, which hides the whole site from search engines.', post: null, fixLink: '/admin/seo' });
  }
  if (settings.defaultShareImage === '/og-default.png') {
    issues.push({ kind: 'share-image', level: 'notice', message: 'The default share image is the built-in one. Upload your own in Settings.', post: null, fixLink: '/admin/settings' });
  }
  if (settings.social.some((s) => /^https:\/\/(www\.)?[a-z]+\.com\/?$/i.test(s.url))) {
    issues.push({ kind: 'social', level: 'notice', message: 'Some social links point to a network’s home page, not your profile.', post: null, fixLink: '/admin/settings' });
  }

  const order = { error: 0, warning: 1, notice: 2 };
  issues.sort((a, b) => order[a.level] - order[b.level]);
  return { checkedAt: now, posts: posts.length, issues };
}
