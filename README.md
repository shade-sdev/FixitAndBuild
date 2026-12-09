# Fix It & Build

Blog for practical repairs, tool reviews and weekend builds. Angular 22 (SSR), Tailwind v4, Supabase, Vercel.
Build plan: [docs/phases.md](docs/phases.md). Post format for AI: [docs/content-format.md](docs/content-format.md).
Production setup: [docs/launch-checklist.md](docs/launch-checklist.md).

## First-time setup

1. `pnpm install`
2. Copy `.env.example` to `.env` and fill in the Supabase URL and service-role key.
3. In Supabase → **SQL Editor**, run [supabase/migrations/001_blog_schema.sql](supabase/migrations/001_blog_schema.sql)
   (tables, search index, counters and the public `media` storage bucket).
4. Run [supabase/migrations/002_backoffice.sql](supabase/migrations/002_backoffice.sql) the same way
   (staff accounts, media library, daily view counts).
5. Run [supabase/migrations/003_monetisation.sql](supabase/migrations/003_monetisation.sql) the same way
   (site settings, redirects, advertisers and campaigns, ad statistics, the social share queue), then
   [supabase/migrations/004_instagram.sql](supabase/migrations/004_instagram.sql) (Instagram in that queue).
6. `pnpm seed` — loads the sample categories, authors, posts and information pages. Safe to re-run.
7. Set `JWT_SECRET` in `.env` (32+ characters; the command to generate one is in `.env.example`), then
   create the first admin: `pnpm admin:create you@example.com "Your Name" [author-slug]`. It prints a
   one-time password; sign in at http://localhost:4200/admin and change it under **Account**.

## Everyday commands

| Command | What it does |
|---|---|
| `pnpm start` | Dev server on http://localhost:4200 with server rendering and the API (`/api/blog/*`) |
| `pnpm build` | Production build into `dist/` |
| `node dist/fixitandbuild/server/server.mjs` | Run the production build locally (port 4000) |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm typecheck:api` | Type-check the server code in `api/` |
| `pnpm seed` | (Re)load sample content into Supabase |
| `pnpm admin:create <email> "<name>" [author-slug]` | Create an admin (or promote and reset an existing account) |
| `pnpm og-image` | Regenerate `public/og-default.png`, the default social share image |

## How it fits together

- **Pages** are rendered on the server so search engines and Facebook/LinkedIn/WhatsApp previews get full HTML
  and Open Graph tags. Data comes from `/api/blog/*`; the responses are embedded in the page so the browser
  doesn't fetch them twice.
- **API**: `api/blog.ts` is a Vercel function. `src/server.ts` mounts the same handler, so `pnpm start` and the
  Node server need no separate API process. It also serves `robots.txt`, `sitemap.xml` and `rss.xml`.
- **Database**: Supabase with Row Level Security on and no public policies — only the server (service-role key)
  reads or writes. Never expose `SUPABASE_SERVICE_ROLE_KEY` to the browser.
- **Backoffice** (`/admin`): rendered in the browser only and never indexed. The API is `api/admin.ts`
  (`/api/admin/*`); every request carries the staff token and is checked against the account and its
  role (admin, editor, author: see the Users page for what each can do). The Authors page manages the
  public bylines used by posts, including profile biographies, portraits and social links.
- **AI tools** (AI Writer, alt text and meta descriptions): the site never calls an AI and
  needs no API key. It copies a prompt for any AI chat (ChatGPT, Claude, Gemini…), and you paste the
  answer back. Prompts live in `src/app/core/content/ai-prompts.ts`; pasted posts are read and checked by
  `ai-import.ts` and the same block validation every save goes through.
- **Settings** (site name, logo, social links, AdSense, Facebook Page): one row in `site_settings`, edited
  under **Settings**. Pages read them at start-up; servers cache them, and the redirect table, for up to
  60 seconds, so a change can take a minute to show everywhere.
- **Ads**: each slot is filled in the browser: a running direct campaign booked for that placement (and
  category), else AdSense once the reader has made a cookie choice, else an "Advertise with us" house ad.
  Views (half the ad on screen) and clicks are counted per day in `ad_stats_daily`; they aren't filtered
  for bots, so treat them as estimates. `ads.txt` is built from the AdSense id plus any lines you add.
- **SEO center**: site-wide checks, redirects (checked before any page is rendered; a published post whose
  address changes gets a 301 automatically) and the robots.txt editor.
- **Social**: share images (link preview, square, story) are drawn in the browser from the hero image.
  Facebook and Instagram items post themselves through the Graph API once a Page id and token are saved
  (Instagram through the professional account linked to that Page, with the square share image, as it
  only takes JPEG). X, Pinterest and LinkedIn wait in the queue for you to share them with one click.
- **Images**: Supabase Storage bucket `media` (public). If the project has image transformations (Pro plan),
  set `IMAGE_TRANSFORMS_ENABLED` in `src/app/core/media/image-loader.ts` to serve resized WebP copies.

## Before going live

- Set a strong `JWT_SECRET` (32+ characters) on Vercel; the server refuses a short one in production.
- Set `SITE_URL=https://fixitandbuild.ykshdesign.com` on Vercel for canonical sitemap/RSS links.
- Have the privacy, terms and cookie pages reviewed — the seeded text is a starting point, not legal advice.
- Newsletter signups are stored in `newsletter_subscribers`; sending the emails needs an email provider.
- Set `CRON_SECRET` on Vercel. On the Hobby plan crons run once a day, so due Facebook posts also go out
  when readers view posts (checked at most every 5 minutes) and whenever the Social page is opened.
- Facebook and Instagram posting: create a Meta app, give it `pages_manage_posts`, `pages_read_engagement`,
  `instagram_basic` and `instagram_content_publish`, and get a long-lived **Page** access token; paste it
  and the Page id under **Settings**. The token is stored on the server only and never sent to the browser.
  For Instagram, switch the account to Business or Creator and link it to the Page; Settings then shows
  "Instagram connected: @name". Meta's docs describe a *user* token for Instagram publishing; Page tokens
  made from it normally work too, and if Instagram refuses, the queue item fails with Meta's message.
- AdSense: personalised ads to readers in the EEA, UK and Switzerland need a Google-certified consent
  platform (CMP). With the site's own banner, ads are served non-personalised to readers who decline.
