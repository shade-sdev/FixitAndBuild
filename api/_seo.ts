// robots.txt, sitemap.xml and rss.xml — generated from the database so new posts appear at once.
import { getCategories, getFeedPosts, getSitemapSlugs } from './_blog.js';

export { robotsTxt } from '../src/app/core/content/robots.js';

const xml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export async function sitemapXml(origin: string): Promise<string> {
  const [posts, categories, rest] = await Promise.all([getFeedPosts(5000), getCategories(), getSitemapSlugs()]);

  const url = (path: string, lastmod?: string, image?: { src: string; alt: string }) =>
    [
      '  <url>',
      `    <loc>${xml(origin + path)}</loc>`,
      lastmod ? `    <lastmod>${lastmod.slice(0, 10)}</lastmod>` : '',
      image ? `    <image:image><image:loc>${xml(image.src)}</image:loc></image:image>` : '',
      '  </url>',
    ]
      .filter(Boolean)
      .join('\n');

  const entries = [
    url('/', posts[0]?.updatedAt),
    ...posts.map((p) => url(`/posts/${p.slug}`, p.updatedAt, p.hero)),
    ...categories.map((c) => url(`/category/${c.slug}`)),
    ...rest.tags.map((t) => url(`/tag/${t}`)),
    ...rest.authors.map((a) => url(`/author/${a}`)),
    ...rest.pages.map((p) => url(`/${p.slug}`, p.updatedAt)),
  ];

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');
}

export async function rssXml(origin: string, siteName: string, description: string): Promise<string> {
  const posts = await getFeedPosts(30);
  const items = posts.map((p) =>
    [
      '    <item>',
      `      <title>${xml(p.title)}</title>`,
      `      <link>${xml(`${origin}/posts/${p.slug}`)}</link>`,
      `      <guid isPermaLink="true">${xml(`${origin}/posts/${p.slug}`)}</guid>`,
      `      <pubDate>${new Date(p.publishedAt).toUTCString()}</pubDate>`,
      `      <dc:creator>${xml(p.author)}</dc:creator>`,
      `      <category>${xml(p.category)}</category>`,
      `      <description>${xml(p.excerpt)}</description>`,
      `      <enclosure url="${xml(p.hero.src)}" type="image/jpeg" length="0" />`,
      '    </item>',
    ].join('\n'),
  );
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">',
    '  <channel>',
    `    <title>${xml(siteName)}</title>`,
    `    <link>${xml(origin)}/</link>`,
    `    <description>${xml(description)}</description>`,
    '    <language>en</language>',
    `    <atom:link href="${xml(origin)}/rss.xml" rel="self" type="application/rss+xml" />`,
    posts[0] ? `    <lastBuildDate>${new Date(posts[0].publishedAt).toUTCString()}</lastBuildDate>` : '',
    ...items,
    '  </channel>',
    '</rss>',
    '',
  ]
    .filter(Boolean)
    .join('\n');
}
