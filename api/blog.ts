// Public blog API — one function for every /api/blog/* route, plus robots.txt, sitemap.xml and
// rss.xml (vercel.json rewrites them to /api/blog?path=…). server.ts mounts the same handler for
// local SSR and `ng serve`. Only ever returns data that is safe for anonymous readers.
import type { VercelRequest, VercelResponse } from '@vercel/node';

import {
  getArticle,
  getAuthorPage,
  getCategories,
  getCategoryPage,
  getHome,
  getInfoPage,
  getSidebar,
  getTagPage,
  search,
} from './_blog.js';
import { type ApiRequest, type ApiResponse, HttpError, pageParam, siteOrigin, str } from './_http.js';
import { adsTxt, liveCampaigns, recordAdEvent } from './_ads.js';
import { maybeRunDueShares, runDueShares } from './_admin-social.js';
import { robotsTxt, rssXml, sitemapXml } from './_seo.js';
import { getSettings } from './_settings.js';
import { contact, helpful, subscribe, view } from './_submit.js';
import { isMissingSchema } from './_supabase.js';

// Browsers revalidate (edits show up at once); the CDN caches briefly and serves stale while it refreshes.
const CACHE_PUBLIC = 'public, max-age=0, s-maxage=60, stale-while-revalidate=600';
// Ads and settings change from the backoffice and must show on the next page view: no stale copies in browsers.
const CACHE_FRESH = 'public, max-age=0, s-maxage=60';
const FRESH = new Set(['ads', 'settings']);
const CACHE_FEEDS = 'public, max-age=0, s-maxage=900, stale-while-revalidate=86400';

type Json = (req: ApiRequest, id?: string) => Promise<unknown>;

const reads: Record<string, Json> = {
  home: (req) => getHome(pageParam(req.query['page'])),
  sidebar: () => getSidebar(),
  categories: () => getCategories(),
  posts: (_req, id) => (id ? getArticle(id) : Promise.resolve(null)),
  category: (req, id) => (id ? getCategoryPage(id, pageParam(req.query['page'])) : Promise.resolve(null)),
  tag: (req, id) => (id ? getTagPage(id, pageParam(req.query['page'])) : Promise.resolve(null)),
  author: (req, id) => (id ? getAuthorPage(id, pageParam(req.query['page'])) : Promise.resolve(null)),
  pages: (_req, id) => (id ? getInfoPage(id) : Promise.resolve(null)),
  settings: () => getSettings(),
  ads: () => liveCampaigns(),
  search: (req) => {
    const q = str(req.query['q'], 100);
    if (!q) throw new HttpError(400, 'Missing search query.');
    return search(q, str(req.query['category'], 80) ?? null, pageParam(req.query['page']));
  },
};

const writes: Record<string, (body: unknown, req: ApiRequest) => Promise<void>> = {
  newsletter: subscribe,
  contact,
  helpful,
  // Reader traffic doubles as the share queue's clock (see maybeRunDueShares).
  view: async (body, req) => {
    await view(body);
    await maybeRunDueShares(siteOrigin(req));
  },
  'ad-event': recordAdEvent,
};

/** Vercel Cron calls this with "Authorization: Bearer $CRON_SECRET". */
function isCron(req: ApiRequest): boolean {
  const secret = process.env['CRON_SECRET'];
  return !!secret && req.headers['authorization'] === `Bearer ${secret}`;
}

export async function handleBlog(req: ApiRequest, res: ApiResponse, path: string): Promise<void> {
  const [resource = '', id] = path.split('/').filter(Boolean);
  const method = (req.method ?? 'GET').toUpperCase();

  try {
    if (resource in writes) {
      res.setHeader('Cache-Control', 'no-store');
      if (method !== 'POST') return void res.status(405).json({ error: 'Method not allowed' });
      await writes[resource](req.body, req);
      return void res.status(200).json({ ok: true });
    }

    if (method !== 'GET' && method !== 'HEAD') return void res.status(405).json({ error: 'Method not allowed' });

    const origin = siteOrigin(req);
    switch (resource) {
      case 'cron-social': {
        res.setHeader('Cache-Control', 'no-store');
        if (!isCron(req)) return void res.status(401).json({ error: 'Unauthorized' });
        return void res.status(200).json(await runDueShares(origin));
      }
      case 'robots':
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', CACHE_FEEDS);
        return void res.status(200).send(robotsTxt(origin, await getSettings()));
      case 'ads-txt': {
        const txt = adsTxt(await getSettings());
        res.setHeader('Content-Type', 'text/plain; charset=utf-8');
        res.setHeader('Cache-Control', CACHE_FEEDS);
        return void res.status(txt ? 200 : 404).send(txt || 'No ads.txt entries yet.\n');
      }
      case 'sitemap':
        res.setHeader('Content-Type', 'application/xml; charset=utf-8');
        res.setHeader('Cache-Control', CACHE_FEEDS);
        return void res.status(200).send(await sitemapXml(origin));
      case 'rss':
        res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
        res.setHeader('Cache-Control', CACHE_FEEDS);
        const site = await getSettings();
        return void res.status(200).send(await rssXml(origin, site.name, site.description));
    }

    const read = reads[resource];
    if (!read) return void res.status(404).json({ error: 'Not found' });
    const data = await read(req, id);
    if (data === null) {
      res.setHeader('Cache-Control', CACHE_PUBLIC);
      return void res.status(404).json({ error: 'Not found' });
    }
    res.setHeader('Cache-Control', resource === 'search' ? 'no-store' : FRESH.has(resource) ? CACHE_FRESH : CACHE_PUBLIC);
    return void res.status(200).json(data);
  } catch (err) {
    res.setHeader('Cache-Control', 'no-store');
    if (err instanceof HttpError) return void res.status(err.status).json({ error: err.message });
    if (isMissingSchema(err)) {
      console.error('Database schema missing: run supabase/migrations/001_blog_schema.sql');
      return void res.status(503).json({ error: 'Not available yet' });
    }
    console.error(`✗ ${method} /api/blog/${path}`, err);
    return void res.status(500).json({ error: 'Something went wrong' });
  }
}

/** Vercel function entry: /api/blog?path=posts/my-slug */
export default function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  return handleBlog(req, res, str(req.query['path'], 300) ?? '');
}
