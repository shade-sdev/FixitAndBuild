/**
 * Parses the inline Markdown subset allowed in post text into segments the template renders
 * as elements. No HTML is ever produced, so content can't inject markup.
 *
 * Supported: **bold**, *italic*, `code`, [text](url). Markers don't nest.
 */
import { isAffiliateLink } from './stores.js';

export type InlineSegment =
  | { kind: 'text'; text: string }
  | { kind: 'strong'; text: string }
  | { kind: 'em'; text: string }
  | { kind: 'code'; text: string }
  | { kind: 'link'; text: string; href: string; external: boolean; /** Shop or affiliate-network link: rel="sponsored". */ sponsored: boolean };

const TOKEN = /\*\*([^*]+)\*\*|\*([^*\s][^*]*)\*|`([^`]+)`|\[([^\]]+)\]\(([^)\s]+)\)/g;

/** Only http(s), mailto, root-relative and in-page links survive; anything else renders as text. */
export function safeHref(href: string): string | null {
  const value = href.trim();
  if (/^(https?:\/\/|mailto:)/i.test(value)) return value;
  if (/^\/(?!\/)/.test(value) || value.startsWith('#')) return value;
  return null;
}

export function parseInline(source: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  let last = 0;

  for (const match of source.matchAll(TOKEN)) {
    const index = match.index ?? 0;
    if (index > last) segments.push({ kind: 'text', text: source.slice(last, index) });

    const [whole, strong, em, code, linkText, linkHref] = match;
    if (strong !== undefined) segments.push({ kind: 'strong', text: strong });
    else if (em !== undefined) segments.push({ kind: 'em', text: em });
    else if (code !== undefined) segments.push({ kind: 'code', text: code });
    else if (linkText !== undefined && linkHref !== undefined) {
      const href = safeHref(linkHref);
      segments.push(
        href
          ? { kind: 'link', text: linkText, href, external: /^https?:\/\//i.test(href), sponsored: isAffiliateLink(href) }
          : { kind: 'text', text: whole },
      );
    }
    last = index + whole.length;
  }

  if (last < source.length) segments.push({ kind: 'text', text: source.slice(last) });
  return segments;
}

/** Plain text with the markers removed: for meta descriptions, JSON-LD and read-time counts. */
export function stripInline(source: string): string {
  return parseInline(source)
    .map((s) => s.text)
    .join('');
}
