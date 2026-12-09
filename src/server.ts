import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';

import { handleAdmin } from '../api/admin';
import { findRedirect } from '../api/_admin-seo';
import { handleBlog } from '../api/blog';

// Local runs read .env (Vercel injects environment variables itself).
if (!process.env['SUPABASE_URL']) {
  try {
    process.loadEnvFile();
  } catch {
    // No .env: API routes answer 500 until the variables are set.
  }
}

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine();

/**
 * Blog API, robots.txt, sitemap.xml and rss.xml. The same handler is deployed as a Vercel function
 * (api/blog.ts); mounting it here makes `ng serve` and `node dist/.../server.mjs` self-contained.
 */
app.use('/api/blog', express.json({ limit: '64kb' }), (req, res, next) => {
  handleBlog(req, res, req.path).catch(next);
});
/** Backoffice API (staff token required). Larger body limit: a long post is sent whole on every save. */
app.use('/api/admin', express.json({ limit: '2mb' }), (req, res, next) => {
  handleAdmin(req, res, req.path).catch(next);
});
app.get('/robots.txt', (req, res, next) => void handleBlog(req, res, 'robots').catch(next));
app.get('/sitemap.xml', (req, res, next) => void handleBlog(req, res, 'sitemap').catch(next));
app.get('/rss.xml', (req, res, next) => void handleBlog(req, res, 'rss').catch(next));
app.get('/ads.txt', (req, res, next) => void handleBlog(req, res, 'ads-txt').catch(next));

/**
 * Serve static files from /browser
 */
// Build files with a content hash in the name never change: cache them for a year. Others
// (favicon, default share image) can change at the same address, so a day.
const HASHED = /-[A-Za-z0-9_-]{8,}\.(?:js|mjs|css|woff2?|ttf)$/;
app.use(
  express.static(browserDistFolder, {
    index: false,
    redirect: false,
    setHeaders: (res, path) =>
      res.setHeader(
        'Cache-Control',
        HASHED.test(path) ? 'public, max-age=31536000, immutable' : 'public, max-age=86400',
      ),
  }),
);

/**
 * Redirects from the SEO center (and old slugs of moved posts), checked before rendering a page.
 * Static files never get here; a missing table (migration 003 not run) just means no redirects.
 */
app.use((req, res, next) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return next();
  if (req.path.startsWith('/admin') || /\.[a-z0-9]{2,5}$/i.test(req.path)) return next();
  findRedirect(req.path)
    .then((hit) => {
      if (!hit) return next();
      const query = req.url.includes('?') && hit.to.startsWith('/') && !hit.to.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
      res.redirect(hit.status, hit.to + query);
    })
    .catch(() => next());
});

/**
 * Handle all other requests by rendering the Angular application.
 */
// Public pages: the CDN keeps a copy for a minute and serves a stale one while it refreshes, so
// readers get cached HTML and edits show within a minute. Browsers always ask again.
const PAGE_CACHE = 'public, max-age=0, s-maxage=60, stale-while-revalidate=600';

app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) => {
      if (!response) return next();
      const cacheable =
        (req.method === 'GET' || req.method === 'HEAD') &&
        !req.path.startsWith('/admin') &&
        !req.path.startsWith('/search') &&
        (response.status === 200 || response.status === 404) &&
        !response.headers.has('cache-control');
      if (cacheable) response.headers.set('Cache-Control', PAGE_CACHE);
      return writeResponseToNodeResponse(response, res);
    })
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 4000.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 4000;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
