// Dashboard figures. Traffic comes from post_views_daily (counted by record_post_view since
// migration 002), so the chart starts empty and fills in from the day the migration runs.
import type { DashboardData, PostStatus } from '../src/app/core/models/admin.js';
import { postState } from '../src/app/core/models/admin.js';
import { db } from './_supabase.js';

type Row = Record<string, unknown>;

function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data;
}

function firstIssue(r: Row): string {
  const seo = (r['seo'] as Record<string, string> | null) ?? {};
  const title = (seo['title'] || (r['title'] as string) || '').trim();
  const description = (seo['description'] || (r['excerpt'] as string) || '').trim();
  const hero = r['hero'] as { alt?: string } | null;
  if (!hero) return 'No hero image';
  if (!hero.alt?.trim()) return 'Hero image has no alt text';
  if (!description) return 'Missing meta description';
  if (title.length > 60) return `Title too long (${title.length} chars)`;
  if (description.length > 160) return `Meta description too long (${description.length} chars)`;
  if (!seo['focusKeyword']) return 'No focus keyword';
  return 'Open the SEO panel for details';
}

export async function getDashboard(): Promise<DashboardData> {
  const nowIso = new Date().toISOString();
  const since30 = new Date(Date.now() - 30 * 864e5).toISOString();

  const [traffic, totals, published, subscribers, subscribers30, unread, top, queue, issues, messages] = await Promise.all([
    db().rpc('views_by_day', { p_days: 30 }),
    db().from('posts').select('views').eq('status', 'published'),
    db().from('posts').select('id', { count: 'exact', head: true }).eq('status', 'published').lte('published_at', nowIso),
    db().from('newsletter_subscribers').select('id', { count: 'exact', head: true }).eq('status', 'active'),
    db().from('newsletter_subscribers').select('id', { count: 'exact', head: true }).eq('status', 'active').gte('created_at', since30),
    db().from('contact_messages').select('id', { count: 'exact', head: true }).eq('handled', false),
    db()
      .from('posts')
      .select('id, slug, title, views, helpful_yes, helpful_no')
      .eq('status', 'published')
      .lte('published_at', nowIso)
      .order('views', { ascending: false })
      .limit(5),
    db()
      .from('posts')
      .select('id, title, status, published_at, updated_at, author:authors(name)')
      .or(`status.in.(draft,review),and(status.eq.published,published_at.gt.${nowIso})`)
      .order('updated_at', { ascending: false })
      .limit(6),
    db()
      .from('posts')
      .select('id, title, excerpt, hero, seo, seo_score')
      .neq('status', 'trash')
      .not('seo_score', 'is', null)
      .lt('seo_score', 70)
      .order('seo_score')
      .limit(5),
    db().from('contact_messages').select('id, name, topic, message, created_at').eq('handled', false).order('created_at', { ascending: false }).limit(4),
  ]);

  for (const r of [published, subscribers, subscribers30, unread]) if (r.error) throw r.error;
  const days = (check(traffic) as Row[]).map((r) => ({ day: String(r['day']), views: Number(r['views'] ?? 0) }));

  return {
    viewsToday: days.at(-1)?.views ?? 0,
    viewsYesterday: days.at(-2)?.views ?? 0,
    views30d: days.reduce((n, d) => n + d.views, 0),
    viewsAllTime: (check(totals) as Row[]).reduce((n, r) => n + Number(r['views'] ?? 0), 0),
    traffic: days,
    published: published.count ?? 0,
    subscribers: subscribers.count ?? 0,
    subscribers30d: subscribers30.count ?? 0,
    unreadMessages: unread.count ?? 0,
    topPosts: (check(top) as Row[]).map((r) => {
      const yes = Number(r['helpful_yes'] ?? 0);
      const votes = yes + Number(r['helpful_no'] ?? 0);
      return {
        id: r['id'] as string,
        slug: r['slug'] as string,
        title: r['title'] as string,
        views: Number(r['views'] ?? 0),
        helpful: votes ? Math.round((yes / votes) * 100) : null,
      };
    }),
    queue: (check(queue) as unknown as Row[]).map((r) => ({
      id: r['id'] as string,
      title: r['title'] as string,
      state: postState(r['status'] as PostStatus, (r['published_at'] as string | null) ?? null),
      date: ((r['status'] === 'published' ? r['published_at'] : r['updated_at']) as string) ?? '',
      author: ((r['author'] as Row | null)?.['name'] as string | undefined) ?? null,
    })),
    seoIssues: (check(issues) as Row[]).map((r) => ({
      id: r['id'] as string,
      title: r['title'] as string,
      score: Number(r['seo_score'] ?? 0),
      issue: firstIssue(r),
    })),
    messages: (check(messages) as Row[]).map((r) => ({
      id: r['id'] as string,
      name: r['name'] as string,
      topic: r['topic'] as string,
      message: String(r['message'] ?? '').slice(0, 160),
      createdAt: r['created_at'] as string,
    })),
  };
}
