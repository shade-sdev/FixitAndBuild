# Stitch prompts — Fix It & Build blog

How to use these with Stitch (stitch.withgoogle.com):

1. Start a **new Web project** and paste **Prompt 0 (Design system)** first. Do not change it once the look is right — every later prompt refers back to it.
2. Then paste **one screen prompt at a time** (Prompt 1, 2, 3…) in the same project. Stitch gives much better results one screen per prompt than with all pages at once.
3. When a screen is right, ask for the **mobile version** ("Now generate the mobile (390px) version of this screen").
4. Export as **HTML + Tailwind**. We will convert to Angular 22 standalone components + Tailwind v4 (same stack as techbridge-studio-ng).

Replace the brand name, categories and sample text if needed. All sample content is placeholder.

---

## Prompt 0 — Design system (paste first)

```
Design a premium, modern editorial blog called "Fix It & Build" with a public website and a separate admin backoffice. Think high-end online magazine: calm, airy, content-first, very fast-feeling. It must look beautiful but stay readable and SEO/ads friendly.

Visual direction:
- Editorial magazine style with generous whitespace, strong typographic hierarchy and large, high-quality photos.
- Typography: an elegant serif for headlines (e.g. Fraunces or Newsreader) and a clean sans for UI and body (e.g. Inter or Geist). Article body text 18–20px, line length max ~70 characters, line height 1.7.
- Color: warm off-white background (#FAFAF7), near-black ink text (#111), one confident accent color (deep amber/orange #E8590C) for links, buttons and highlights, plus a muted secondary (slate). Full dark mode variant (deep charcoal #0E0F11, not pure black).
- Rounded corners 12–16px on cards and images, subtle 1px borders, very soft shadows, smooth hover lifts on cards, image zoom on hover.
- Category labels as small uppercase pill chips with distinct soft tint per category.
- Icons: thin line icons (Lucide style).
- Accessibility: WCAG AA contrast everywhere, visible focus rings, large tap targets (44px min).

Ad placements are a first-class part of the layout. Every ad slot is a clearly labelled box with a small "Advertisement" caption above it and a FIXED reserved size so the page never jumps when ads load:
- Leaderboard 728x90 (desktop) / 320x100 (mobile)
- Sidebar rectangle 300x250 and sticky half-page 300x600
- In-article responsive slot between paragraphs
- Native "Sponsored" card that looks like a post card but with a "Sponsored by <Company>" tag
Ads must feel integrated and tasteful, never cluttered.

Global header: logo left, main category navigation, search icon, dark-mode toggle, "Subscribe" accent button. Sticky, shrinks slightly on scroll, translucent blur background.
Global footer: logo + short tagline, category links, pages (About, Contact, Advertise with us, Privacy, Terms, Cookie policy), social icons (Facebook, X, Instagram, Pinterest, YouTube, LinkedIn), newsletter signup, copyright.

Placeholder categories: DIY & Repairs, Home Improvement, Tech Fixes, Tools & Reviews, Build Projects, Guides.

The admin backoffice uses the same fonts and accent color but a denser, app-style UI: left sidebar navigation, top bar, cards, tables, light and dark mode, similar to Linear / Notion / Vercel dashboards.
```

---

## PUBLIC WEBSITE

### Prompt 1 — Home page

```
Using the Fix It & Build design system, design the HOME page (desktop 1440px).

Sections top to bottom:
1. Sticky global header.
2. Leaderboard ad slot (728x90) centered below the header.
3. Hero: one large featured post on the left (big image, category chip, serif headline, 2-line excerpt, author avatar + name, date, read time) and a stacked list of 3 smaller "Trending" posts on the right with numbers 01–03.
4. "Latest posts" grid: 3 columns of post cards (image 16:9, category chip, headline, excerpt, author, read time). One card in the grid is a native "Sponsored by <Company>" card. Right sidebar with: 300x250 ad, "Popular this week" ranked list, newsletter signup card, category list with post counts, tag cloud, sticky 300x600 ad at the bottom.
5. Full-width category spotlight band: horizontal scroll of category tiles with background images and post counts.
6. "Editor's picks": bento-style grid mixing one tall card, one wide card and small cards.
7. In-feed ad slot (responsive, full content width).
8. "Watch" section: video post cards with play icon overlays and durations.
9. Newsletter call to action band with accent background, short pitch, email field and button.
10. "Load more" button + numbered pagination below (for SEO crawlability).
11. Global footer.
```

### Prompt 2 — Article / post page (most important)

```
Design the ARTICLE page for Fix It & Build (desktop 1440px). This is the most important page: optimized for reading, SEO, social sharing and ad revenue.

Layout:
- Sticky header with a thin accent reading-progress bar at its bottom edge.
- Breadcrumbs: Home › Category › Post title.
- Article header: category chip, large serif H1 headline, subtitle/dek, author avatar + name + "Updated" date + read time, share buttons row (Facebook, X, Pinterest, WhatsApp, LinkedIn, copy link).
- Full-width hero image with a caption and photo credit beneath.
- Two-column body: main column (~720px reading width) and a right sidebar.
- Left of the body on wide screens: a sticky vertical share bar.

Main column content must show EVERY content block type the posts can contain, so they all get designed:
  - Intro paragraph with a drop cap
  - "Key takeaways" summary box with checkmark bullets
  - Collapsible Table of contents
  - H2 and H3 headings with anchor link icons on hover
  - Paragraphs with bold, italic, inline links and inline code
  - Single image with caption (content width), wide image (breaks out wider than text), and a 2–3 image gallery grid with lightbox hint
  - Embedded video (16:9) with caption
  - Pull quote in large serif italic with accent rule
  - Callout boxes: Tip (green), Warning (amber), Danger (red), Note (blue), each with icon
  - Numbered step-by-step block (Step 1, 2, 3 with optional image per step)
  - Bulleted and numbered lists
  - "Tools & materials needed" checklist card
  - Comparison table with zebra rows
  - Pros / Cons two-column card
  - Code block with copy button
  - FAQ accordion section at the end (for FAQ rich results)
  - Product / affiliate recommendation card with image, rating stars and CTA button
  - In-article ad slots placed after paragraph 3 and in the middle, with "Advertisement" label and reserved height

- After the article: tag chips, "Was this helpful?" thumbs up/down, large share bar ("Share this on Facebook" primary button), author bio box with photo, bio and social links, Previous / Next post navigation, "Related posts" 3-card row, leaderboard ad, comments section placeholder.
- Right sidebar: sticky mini table of contents that highlights the current section, 300x250 ad, newsletter card, "Popular" list, sticky 300x600 ad.
```

### Prompt 3 — Category page

```
Design the CATEGORY archive page for "DIY & Repairs" (desktop 1440px).
- Category hero band: category name in large serif, short description, post count, subtle themed background image with dark overlay.
- Sub-category / tag filter chips row and a sort dropdown (Latest, Most popular, Oldest).
- First post as a wide featured card, then a 3-column post grid with a native sponsored card inside the grid and an in-feed ad slot after the 6th card.
- Right sidebar: 300x250 ad, popular in this category, newsletter, other categories.
- Numbered pagination at bottom. Global header and footer.
```

### Prompt 4 — Tag page + Search results

```
Design two screens for Fix It & Build:

A) TAG page "#plumbing": compact header with tag name, post count and related tags chips, then a list layout (image left, text right) of posts, with an in-feed ad slot every 5 items, and pagination.

B) SEARCH: full-screen search overlay opened from the header search icon (large input, recent searches, popular searches chips, instant result previews with thumbnails, keyboard hint "Esc to close"), and a SEARCH RESULTS page with query shown, result count, filters (category, date, content type: article/video/guide), highlighted matching words in results, and a friendly empty state with suggestions.
```

### Prompt 5 — Author page

```
Design the AUTHOR profile page for Fix It & Build: large author header with photo, name, role, bio, social links, stats (posts, total reads), expertise chips. Below, the author's posts in a 3-column grid with pagination, and a sidebar with a 300x250 ad and newsletter card.
```

### Prompt 6 — Advertise with us (for companies)

```
Design an "ADVERTISE WITH US" landing page for Fix It & Build aimed at companies who want to buy ads directly.
- Hero with headline "Reach builders, makers and fixers", short pitch and "Request a media kit" button.
- Audience stats row: monthly readers, page views, newsletter subscribers, social followers, top countries.
- Ad formats showcase: visual mockups of each placement (leaderboard, sidebar, in-article, sponsored post, newsletter sponsorship, homepage takeover) with dimensions and short descriptions.
- Simple pricing / packages cards (Starter, Growth, Premium) with "Contact sales" buttons.
- Logos of past advertisers strip, testimonial, FAQ accordion.
- Contact form: company name, contact name, email, website, budget range select, campaign dates, message, file upload for creatives, submit button.
```

### Prompt 7 — About, Contact, Legal, Newsletter, 404

```
Design these simple pages for Fix It & Build, all with global header and footer:
1. ABOUT: mission statement hero, story section with image, team/authors grid, values, newsletter CTA.
2. CONTACT: contact form (name, email, subject select, message), contact details card, social links.
3. LEGAL page template (Privacy policy / Terms / Cookie policy): narrow readable column, sticky sidebar table of contents, "Last updated" date.
4. NEWSLETTER confirmation / thank-you page with illustration and suggested posts.
5. 404 page: friendly illustration (broken tool theme), search box, popular posts.
6. COOKIE CONSENT banner and preferences modal (GDPR, required for Google AdSense): Accept all, Reject all, Customize with toggles for Necessary, Analytics, Advertising. Equal visual weight for Accept and Reject.
```

### Prompt 8 — Mobile versions

```
Generate the MOBILE (390px) versions of the Home page and Article page for Fix It & Build:
- Header with logo, search and hamburger; full-screen slide-in menu with categories, dark-mode toggle and social links.
- Single-column cards, 320x100 mobile ad slots, in-article ads with reserved height.
- Article page: reading progress bar, collapsible table of contents at top, bottom sticky share bar (Facebook, WhatsApp, X, copy link) that hides on scroll down and shows on scroll up.
- Optional sticky bottom anchor ad (320x50) with a close button.
```

### Prompt 9 — Social share preview cards

```
Design the social sharing image template for Fix It & Build posts (1200x630, Open Graph / Facebook link preview) in 3 variations:
1. Full-bleed photo with dark gradient, category chip, large serif headline, logo bottom-left.
2. Split layout: photo right, headline and author left on off-white.
3. Bold accent-color background with headline only and small logo.
Also design a square 1080x1080 version and a vertical 1080x1920 story version of variation 1 for Facebook/Instagram posts.
```

---

## ADMIN BACKOFFICE

### Prompt 10 — Login + Dashboard

```
Design the ADMIN BACKOFFICE for Fix It & Build (desktop 1440px), app-style UI using the same fonts and accent color.

A) LOGIN screen: split layout, left brand panel with a large editorial photo and tagline, right minimal login form (email, password, "Sign in" button, magic link option).

B) DASHBOARD:
- Left sidebar navigation: Dashboard, Posts, New post, AI Import, Smart Compose, Media library, Categories & Tags, Ads, Advertisers, SEO, Social, Newsletter, Users, Settings. Collapsible, with icons.
- Top bar: global search / command palette hint (Ctrl+K), "New post" accent button with dropdown (Blank post, From AI JSON, Smart Compose), notifications, dark mode toggle, user avatar.
- KPI cards: page views today, visitors, ad revenue (AdSense + direct), newsletter subscribers, with sparklines and % change.
- Traffic line chart (last 30 days) and a top posts table (title, views, avg. read time, shares).
- Drafts & scheduled posts list with status badges (Draft, Scheduled, Published, Needs review).
- Active ad campaigns card with impressions, clicks, CTR, days remaining.
- "SEO health" card listing posts with issues (missing meta description, missing alt text, title too long).
- Quick actions: New post, Import AI content, Upload media.
```

### Prompt 11 — Posts list

```
Design the POSTS management screen in the Fix It & Build admin.
- Header with title, post count, "New post" button and tabs: All, Published, Scheduled, Drafts, Needs review, Trash.
- Toolbar: search, filters (category, author, date range, has video), sort, view toggle (table / grid).
- Table rows: thumbnail, title + slug, category chip, author, status badge, SEO score badge (green/amber/red), views, publish date, row actions on hover (Edit, Preview, Share to Facebook, Duplicate, Delete).
- Bulk action bar appears when rows are selected (Publish, Change category, Delete).
- Empty state illustration and pagination.
```

### Prompt 12 — Post editor (block editor)

```
Design the POST EDITOR in the Fix It & Build admin. It must be extremely easy and pleasant to use, like Notion / Ghost editor.

Layout: three areas.
1. Top bar: back arrow, post title, autosave status ("Saved 2s ago"), device preview toggle (desktop/tablet/mobile), "Preview" button, "Schedule" and accent "Publish" split button.
2. Center canvas: WYSIWYG block editor showing the post exactly as it will look on the site. Large title field, subtitle field, hero image drop zone. Each block has a drag handle and a "+" inserter on hover. The "+" opens a block menu with search: Paragraph, Heading, Image, Wide image, Gallery, Video, Quote, Callout (Tip/Warning/Note/Danger), Steps, List, Checklist, Table, Pros/Cons, Code, FAQ, Product card, Embed (YouTube/Facebook/Instagram), Divider, Ad slot. Floating formatting toolbar when text is selected (bold, italic, link, heading, highlight, AI rewrite). Slash "/" command hint.
3. Right settings panel with collapsible tabs:
   - Post: slug, category, tags, author, publish date, featured toggle, excerpt.
   - SEO: meta title and description with character counters, focus keyword, live Google search result preview, SEO checklist with pass/fail items, schema type select (Article, HowTo, FAQ, Review).
   - Social: Facebook/Open Graph preview card, custom social title, description and image, Twitter/X card preview, "Generate share image" button.
   - Ads: toggle auto in-article ads, number of in-article ads, disable ads for this post, assign a sponsor.
   - Media: list of images in the post with alt text fields and warnings for missing alt text.
```

### Prompt 13 — AI Import (structured AI output → post)

```
Design the "AI IMPORT" screen in the Fix It & Build admin, used to turn AI-generated content into a post in one click.
- Step indicator at top: 1 Paste content → 2 Match images → 3 Review → 4 Publish.
- Step 1: large code editor area to paste structured AI output (JSON or Markdown with special blocks), with "Validate" button, a format help drawer showing the expected schema with an example, and a "Copy AI prompt template" button. Validation results list with green checks and red errors (e.g. "Block 7: image 'hero-drill.jpg' not found").
- Step 2: images referenced by the AI content shown as a list on the left with their placeholders/descriptions; right side is an upload drop zone and media library picker; each placeholder gets matched to an uploaded image with a thumbnail and a status (Matched / Missing). Auto-match button.
- Step 3: split view, left the parsed block outline (draggable list of blocks with type icons), right a live rendered preview of the post on desktop or mobile. Inline warnings for SEO issues.
- Step 4: summary card (title, category, slug, word count, images, schedule) with "Open in editor", "Save draft" and accent "Publish" buttons.
```

### Prompt 14 — Smart Compose (auto-place images)

```
Design the "SMART COMPOSE" screen in the Fix It & Build admin: the user drops raw text and a bunch of images, and the system automatically builds a nicely formatted post and places images where they fit.
- Left panel "Inputs": large text area for raw article text, and an image drop zone with uploaded thumbnails (each with an auto-generated alt text and description shown under it). Options: tone, auto-add table of contents, auto-add key takeaways, auto-add FAQ, number of in-article ads, layout style (Classic / Magazine / Step-by-step guide).
- Accent "Compose post" button with a sparkle icon and a progress state ("Analyzing text… Matching images… Building layout…").
- Right panel "Result": rendered post preview where each placed image shows a small badge with the reason/confidence ("Matched to section: Removing the old faucet – 92%"). Users can drag an image to a different position, swap images, or click "Re-place" on any image. Unused images shown in a tray at the bottom.
- Toolbar: "Regenerate layout", "Accept & open in editor".
```

### Prompt 15 — Media library

```
Design the MEDIA LIBRARY screen in the Fix It & Build admin (images and videos stored in a cloud bucket).
- Big drag-and-drop upload area with upload progress items.
- Masonry grid of media with type filter (Images, Videos), folders/by-post grouping, search, sort, and "Unused" filter.
- Selecting an item opens a right detail drawer: large preview, file name, dimensions, size, format, alt text field with "Generate alt text" AI button, caption, credit, focal point picker for cropping, list of posts using it, copy URL, replace and delete buttons.
- Also show the same library as a MODAL picker used from the editor.
```

### Prompt 16 — Ads manager + Advertisers

```
Design the ADS management section of the Fix It & Build admin.
A) ADS OVERVIEW: revenue cards (AdSense, direct campaigns, total), revenue chart, and a visual "Placement map": a wireframe of the home and article pages with each ad slot highlighted and clickable, showing what fills it (Google AdSense / Direct campaign name / Empty) and a toggle to enable/disable each slot.
B) CAMPAIGNS list: table with advertiser logo, campaign name, placements, start/end dates, status, impressions, clicks, CTR, budget used progress bar.
C) CREATE CAMPAIGN form: advertiser select, campaign name, placement(s) multi-select with size hints, creative upload (image/HTML/native post), target URL with UTM builder, targeting by category/tags/device, schedule, priority vs AdSense fallback, frequency cap, live preview of the creative in its slot.
D) ADVERTISERS list: company cards with logo, contact, active campaigns, total spend, and a "Send report" button.
E) ADSENSE settings card: publisher ID, auto ads toggle, ads.txt status check, consent mode status.
```

### Prompt 17 — Categories & Tags, SEO, Social, Settings, Users

```
Design these remaining admin screens for Fix It & Build:
1. CATEGORIES & TAGS: two-pane layout, category tree with drag to reorder, edit panel (name, slug, description, color, cover image, SEO title/description), tags table with merge and post counts.
2. SEO CENTER: site-wide SEO score, issues list grouped by severity, sitemap status, robots.txt editor, redirects manager (from → to, type 301/302), default meta and Open Graph settings, structured data settings.
3. SOCIAL: connected accounts (Facebook Page, Instagram, X, Pinterest, LinkedIn) with connect buttons, a share queue / calendar of scheduled social posts, composer to share a post with preview of the Facebook link card, and caption suggestions.
4. SETTINGS: tabs for General (site name, logo, favicon, language, timezone), Appearance (accent color, fonts, dark mode default), Reading (posts per page, comments on/off), Newsletter, Integrations (Google Analytics, Search Console, AdSense, Supabase storage status), API keys for the AI.
5. USERS & ROLES: users table with roles (Admin, Editor, Author), invite user modal, permissions matrix.
```
