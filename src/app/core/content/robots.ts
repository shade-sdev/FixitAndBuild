import type { SiteSettings } from '../models/settings';

// robots.txt, shared by the server (api/_seo.ts serves it) and the SEO center (live preview).

/** Crawlers that collect training data for AI models; search engines are unaffected. */
export const AI_CRAWLERS = [
  'GPTBot',
  'ChatGPT-User',
  'Google-Extended',
  'CCBot',
  'ClaudeBot',
  'anthropic-ai',
  'PerplexityBot',
  'Bytespider',
  'Applebot-Extended',
  'meta-externalagent',
];

export function robotsTxt(origin: string, settings: Pick<SiteSettings, 'robots' | 'blockAiCrawlers'>): string {
  const lines = ['User-agent: *', 'Allow: /', 'Disallow: /api/', 'Disallow: /admin', 'Disallow: /search', ''];
  if (settings.blockAiCrawlers) {
    for (const bot of AI_CRAWLERS) lines.push(`User-agent: ${bot}`, 'Disallow: /', '');
  }
  const extra = settings.robots.trim();
  if (extra) lines.push('# Added in the SEO center', ...extra.split(/\r?\n/).map((l) => l.trim()), '');
  lines.push(`Sitemap: ${origin}/sitemap.xml`, '');
  return lines.join('\n');
}

/** Lines a robots.txt parser wouldn't understand (typos are silently ignored by crawlers). */
export function robotsProblems(extra: string): string[] {
  const known = /^(user-agent|allow|disallow|sitemap|crawl-delay|host|clean-param)\s*:/i;
  return extra
    .split(/\r?\n/)
    .map((l, i) => ({ l: l.trim(), n: i + 1 }))
    .filter(({ l }) => l && !l.startsWith('#') && !known.test(l))
    .map(({ l, n }) => `Line ${n} (“${l.slice(0, 40)}”) isn’t a robots.txt rule.`);
}
