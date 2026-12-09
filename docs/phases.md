# Fix It & Build — build phases

Stack: Angular 22 (standalone, signals, zoneless, SSR + hydration), Tailwind v4, Supabase (Postgres + Storage),
Vercel. Same patterns as techbridge-studio-ng, plus **server-side rendering** so Google and social crawlers
(Facebook, LinkedIn, WhatsApp — they don't run JavaScript) get complete HTML and Open Graph tags.

Designs: `stitch/` (one folder per screen). Design tokens: `stitch/fix_it_build_design_system.md` → `src/styles.css`.

---

## Phase 1 — Foundation & public reading experience ✅

- SSR with hydration and event replay; every public route rendered on request (`app.routes.server.ts`).
- Tailwind v4 design tokens with semantic colours that flip for dark mode (`.dark` on `<html>`, no flash).
- Content model (`core/models/content.ts`): a post body is a list of typed blocks — the format the AI writes
  and the editor edits. See `docs/content-format.md`.
- Block renderer for all 18 block types, safe inline Markdown (no HTML ever rendered), automatic in-article ads.
- Pages: home, article, category, tag, 404 (real 404 status). Header with mobile menu, footer, cookie consent.
- SEO: titles, descriptions, canonical, Open Graph + Twitter cards, `article:*` tags, rel prev/next,
  JSON-LD (Organization, WebSite, BlogPosting, HowTo, FAQPage, BreadcrumbList, ItemList).
- Ad slots with fixed reserved sizes (no layout shift), house creatives for now.
- Sample data behind `BlogApi` (now `scripts/seed-content.ts`, loaded into Supabase in Phase 2).
- Accessibility: axe clean on every page in light and dark mode.

## Phase 2 — Supabase data & remaining public pages ✅ (built; needs the migration run)

- Schema `supabase/migrations/001_blog_schema.sql`: categories, authors, tags, posts (blocks as JSONB,
  full-text search, view and helpful counters), post_tags, pages, newsletter_subscribers, contact_messages,
  public `media` bucket. RLS on, server-only access.
- `pnpm seed` loads the sample content (`scripts/seed-content.ts`, `scripts/seed-pages.ts`).
- API `api/blog.ts` (Vercel function, also mounted in `server.ts`): home, sidebar, categories, posts, category,
  tag, author, search, pages; POST newsletter, contact, helpful, view. 503 "back soon" pages when the
  database is unreachable, real 404s for missing content.
- `BlogApi` uses HttpClient; SSR responses are reused by the browser (transfer cache).
- `sitemap.xml` (with images), `robots.txt`, `rss.xml`, default share image `public/og-default.png`.
- Pages: search (with category filters), author profile, about, contact, advertise (media-kit form),
  privacy, terms, cookies, newsletter confirmed. Author links on articles; view and helpful-vote tracking.
- Optional Supabase image loader (needs image transformations, Pro plan).
- Later: newsletter emails need an email provider (Phase 5); legal text needs a professional review.

## Phase 3 — Backoffice core ✅ (built; needs migration 002 and a first admin)

- Schema `supabase/migrations/002_backoffice.sql`: `staff_users`, `media`, `post_views_daily`, review/trash
  statuses, `seo_score`, plus `media_usage()` and `views_by_day()`. SVG uploads are no longer accepted.
- Sign-in like techbridge: `staff_users` with PBKDF2 hashes, 8-hour HS256 tokens (`JWT_SECRET`), the account
  re-checked on every request (blocking or demoting is instant), login throttling. `pnpm admin:create`
  makes the first admin. API: `api/admin.ts` (`/api/admin/*`), `no-store` and `X-Robots-Tag: noindex`.
- Roles: **admin** (everything), **editor** (publish, edit anyone's posts, taxonomy, all media),
  **author** (own drafts → submit for review, own uploads). One map in `src/app/core/models/admin.ts`
  drives both the API checks and the UI.
- `/admin` is rendered in the browser only (`RenderMode.Client`), lazy, guarded, `noindex`.
- Dashboard: views (today, 30 days, chart), top posts, publishing queue, SEO issues, reader messages.
- Posts list: status tabs with counts, search, category/author/video/date filters, sort, bulk publish /
  draft / trash / restore / delete / move to category, SEO score per post.
- Post editor: 18 block types with an insert menu, move/duplicate/delete/collapse; live preview through
  the public `PostBody` (desktop/mobile); Post, SEO (Google preview, checklist, focus keyword), Social
  (Facebook card) and Ads tabs; autosave for drafts and posts in review, explicit Update for live posts;
  publish / schedule (future date) / submit for review / unpublish; conflict detection when two people
  edit; Ctrl/Cmd+S saves. Blocks and publish rules are validated on the server (`post-rules.ts`).
- Media library: direct uploads to Supabase Storage via signed URLs (large images resized to WebP in the
  browser), alt text, caption, credit, focal point, "used in" tracking, delete only when unused; a picker
  dialog used by the editor and category covers.
- Categories (order, colour, cover) & tags (rename, merge, delete); users & roles with one-time passwords.

## Phase 4 — AI content tools ✅ (built)

Copy-paste only: the site never calls an AI and needs no API key. Each tool copies a prompt for any AI
chat; the person adds their details there and pastes the answer back. When the browser blocks the
clipboard, the prompt is shown selected for copying by hand. Prompts: `src/app/core/content/ai-prompts.ts`.

- **AI Writer** (`/admin/ai`, replaced AI Import and Smart Compose): your notes (a topic and facts, rough
  notes or a full draft) + optional photos (upload or library) → copy one prompt carrying the notes, the
  photo list, the format, house rules and category slugs; attach the same photos in the AI chat → paste
  the answer (code fences and chat text are ignored; broken JSON gets a clear message) → every photo shows
  where the AI put it, with its reason and confidence; move any of them. Optionally the AI asks for extra
  photos: those spots stay in place and are filled by choosing from the library or uploading files named
  after them (empty ones are dropped) → review (category/author, what's still needed, preview) → create
  the draft and open the editor.
- **Alt text**: "Copy AI prompt for alt text" in the media library and the image picker.
- **Meta description**: "Copy AI prompt" under the meta description in the editor's SEO tab.
- **Affiliate product links**: the Product card's first field is the shop link. "Get product details"
  reads the page (`api/_link-preview.ts`: JSON-LD Product, Open Graph, Amazon's product box) and shows a
  preview; "Use these details" fills name, price, rating and shop, and saves the photo to the media
  library. The link's shop and affiliate ID are checked as you type (`src/app/core/content/stores.ts`:
  Amazon `tag`, AliExpress portal links, eBay `campid`, short links, affiliate networks). Pages are
  fetched only over https and never from private addresses, redirects included. Amazon answers most
  tries (it randomly shows a bot check; the server retries twice); eBay, AliExpress and Home Depot refuse
  automatic previews, so those cards are filled in by hand. On the site, product cards and shop links in
  the text get `rel="sponsored"`, and posts with any of them show an affiliate disclosure.
- Parsing, placeholder matching and photo moves: `src/app/core/content/ai-import.ts` (unit tested).
  Everything pasted ends in `validateBlocks`, so it can't add anything unsafe to a post.

## Phase 5 — Monetisation & distribution ✅ (built; needs migration 003)

- Schema `supabase/migrations/003_monetisation.sql`: `site_settings`, `redirects`, `advertisers`,
  `ad_campaigns`, `ad_stats_daily`, `social_posts`, plus `record_ad_event()` and `record_redirect_hit()`.
- New capabilities: `ads.manage` and `settings.manage` (admin), `social.manage` and `seo.manage` (admin, editor).
- Instagram (`004_instagram.sql`): posted through the Facebook Page's linked professional account with the
  same token: a media container from the square share image (JPEG only), then `media_publish`.
- Still open: AdSense needs a certified CMP for personalised ads in the EEA/UK; ad counts aren't bot-filtered.

Planned scope:

- Ads manager: placement map, direct campaigns (advertiser, creative, dates, targeting, frequency cap),
  AdSense fallback with consent mode v2, `ads.txt`, impression/click tracking.
- Advertisers list and reports.
- Social: share image generation (OG 1200×630, square, story), share queue, Facebook Page posting.
- SEO center: site-wide issues, redirects, robots editor. Settings (site name, logo, integrations).

## Phase 6 — Hardening & launch ✅ (engineering complete; account setup remains)

- Performance budgets: 500 kB initial-bundle warning / 650 kB error and 4/8 kB component-style limits
  (`angular.json`). Below-the-fold regions use incremental hydration and viewport-triggered `@defer`.
- Cache policy: content-hashed scripts/styles/fonts and uploaded media get long-lived caching; public SSR
  pages use short CDN caching with stale-while-revalidate. The production SSR host allowlist contains the
  custom domain.
- CI (`.github/workflows/ci.yml`) runs the production build, API typecheck, unit suite, and Chromium
  Playwright smoke tests. Axe checks cover the public home page in light and dark mode, a category page,
  and admin sign-in.
- Vercel Analytics and Speed Insights are wired into the public layout and only load after analytics
  consent. Deployment headers and deep-link fallback are in `vercel.json`.
- The custom domain is `fixitandbuild.ykshdesign.com`. Search Console verification, enabling Vercel
  Analytics/Speed Insights, and CI branch protection require account-owner access; follow
  [the launch checklist](launch-checklist.md).
