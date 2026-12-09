/**
 * Loads the sample content into Supabase. Run after supabase/migrations/001_blog_schema.sql:
 *
 *   pnpm seed
 *
 * Idempotent: rows are upserted by slug, so running it again refreshes the sample content
 * without duplicating it. Posts you created yourself are never touched.
 */
import { createClient } from '@supabase/supabase-js';

import { plainText, readMinutes } from '../src/app/core/content/post-layout.ts';
import { AUTHORS, CATEGORIES, POSTS } from './seed-content.ts';
import { PAGES } from './seed-pages.ts';

const url = process.env['SUPABASE_URL'];
const key = process.env['SUPABASE_SERVICE_ROLE_KEY'];
if (!url || !key) throw new Error('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY must be set (see .env.example)');

const db = createClient(url, key, { auth: { persistSession: false } });

const titleCase = (slug: string) =>
  slug
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

async function upsert<T extends Record<string, unknown>>(table: string, rows: T[]): Promise<Map<string, string>> {
  const { data, error } = await db.from(table).upsert(rows, { onConflict: 'slug' }).select('id, slug');
  if (error) throw new Error(`${table}: ${error.message}`);
  console.log(`✓ ${table}: ${data.length}`);
  return new Map(data.map((r) => [r.slug as string, r.id as string]));
}

async function main(): Promise<void> {
  const categoryIds = await upsert(
    'categories',
    CATEGORIES.map((c, i) => ({
      slug: c.slug,
      name: c.name,
      description: c.description,
      tone: c.tone,
      cover: c.cover ?? null,
      sort_order: i,
    })),
  );

  const authorIds = await upsert(
    'authors',
    AUTHORS.map((a) => ({ slug: a.slug, name: a.name, role: a.role, bio: a.bio, avatar: a.avatar, social: a.social ?? {} })),
  );

  const tagSlugs = [...new Set(POSTS.flatMap((p) => p.tags))];
  const tagIds = await upsert(
    'tags',
    tagSlugs.map((slug) => ({ slug, name: titleCase(slug) })),
  );

  // Sample popularity so "Popular" and "Trending" have something to sort by.
  const postIds = await upsert(
    'posts',
    POSTS.map((p, i) => ({
      slug: p.slug,
      title: p.title,
      subtitle: p.subtitle,
      excerpt: p.excerpt,
      category_id: categoryIds.get(p.categorySlug),
      author_id: authorIds.get(p.authorSlug),
      status: 'published',
      published_at: p.publishedAt,
      hero: p.hero,
      blocks: p.blocks,
      body_text: plainText(p.blocks),
      read_minutes: readMinutes(p.blocks),
      featured: !!p.featured,
      editors_pick: i >= 3 && i < 7,
      video: p.video ?? null,
      sponsor: p.sponsor ?? null,
      seo: p.seo ?? null,
      ads: p.ads ?? null,
      views: ((i * 7919) % 5000) + 200,
    })),
  );

  const links = POSTS.flatMap((p) => p.tags.map((t) => ({ post_id: postIds.get(p.slug)!, tag_id: tagIds.get(t)! })));
  const { error: linkError } = await db.from('post_tags').upsert(links, { onConflict: 'post_id,tag_id' });
  if (linkError) throw new Error(`post_tags: ${linkError.message}`);
  console.log(`✓ post_tags: ${links.length}`);

  await upsert(
    'pages',
    PAGES.map((p) => ({ ...p, status: 'published' })),
  );

  console.log('Done.');
}

try {
  await main();
} catch (err) {
  console.error(`✗ ${err instanceof Error ? err.message : String(err)}`);
  if (String(err).includes('schema cache')) console.error('  Run supabase/migrations/001_blog_schema.sql in the Supabase SQL editor first.');
  process.exitCode = 1;
}
