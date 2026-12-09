import type { Block, HeadingBlock, PostAds } from '../models/content.js';
import { stripInline } from './inline-markdown.js';

const WORDS_PER_MINUTE = 230;

export interface TocEntry {
  id: string;
  text: string;
  level: 2 | 3;
}

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** All readable text in a block, used for read time. */
function blockText(block: Block): string {
  switch (block.type) {
    case 'paragraph':
    case 'callout':
      return stripInline(block.text);
    case 'heading':
    case 'quote':
      return block.text;
    case 'list':
    case 'checklist':
    case 'keyTakeaways':
      return block.items.map(stripInline).join(' ');
    case 'steps':
      return block.steps.map((s) => `${s.title} ${stripInline(s.text)}`).join(' ');
    case 'table':
      return [...block.headers, ...block.rows.flat()].join(' ');
    case 'prosCons':
      return [...block.pros, ...block.cons].join(' ');
    case 'faq':
      return block.items.map((i) => `${i.question} ${stripInline(i.answer)}`).join(' ');
    case 'code':
      return block.code;
    default:
      return '';
  }
}

/** All readable text of a post body as one plain string (search index, read time). */
export function plainText(blocks: Block[]): string {
  return blocks.map(blockText).filter(Boolean).join(' ');
}

export function readMinutes(blocks: Block[]): number {
  const words = plainText(blocks).split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

/** Gives every heading a unique anchor id (kept when the author set one). */
export function withHeadingIds(blocks: Block[]): Block[] {
  const used = new Set<string>();
  return blocks.map((block) => {
    if (block.type !== 'heading') return block;
    const base = block.id || slugify(block.text) || 'section';
    let id = base;
    for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
    used.add(id);
    return { ...block, id } satisfies HeadingBlock;
  });
}

/** Table of contents from H2/H3 headings plus the FAQ section. Expects ids from withHeadingIds. */
export function tableOfContents(blocks: Block[]): TocEntry[] {
  const entries: TocEntry[] = [];
  for (const block of blocks) {
    if (block.type === 'heading' && block.id) {
      entries.push({ id: block.id, text: block.text, level: block.level });
    } else if (block.type === 'faq') {
      entries.push({ id: 'faq', text: block.title ?? 'Frequently asked questions', level: 2 });
    } else if (block.type === 'steps' && block.title) {
      entries.push({ id: 'steps', text: block.title, level: 2 });
    }
  }
  return entries;
}

/**
 * Decides where in-article ads go.
 *
 * - Ads disabled for the post → every ad block is removed.
 * - The post places its own `ad` blocks → those are kept (up to the limit).
 * - Otherwise ads are inserted automatically: the first after the 3rd paragraph, the rest spread
 *   evenly through the remaining body, never next to another ad, never as the last block.
 */
export function placeAds(blocks: Block[], ads: PostAds | undefined): Block[] {
  const limit = ads?.inArticle ?? 2;
  if (ads?.disabled || limit <= 0) return blocks.filter((b) => b.type !== 'ad');

  if (blocks.some((b) => b.type === 'ad')) {
    let kept = 0;
    return blocks.filter((b) => b.type !== 'ad' || ++kept <= limit);
  }

  const paragraphIndexes = blocks.flatMap((b, i) => (b.type === 'paragraph' ? [i] : []));
  if (paragraphIndexes.length < 3) return blocks;

  const first = paragraphIndexes[2] + 1;
  const positions = new Set<number>([first]);
  const remaining = blocks.length - first;
  const extra = limit - 1;
  for (let n = 1; n <= extra; n++) {
    const target = first + Math.round((remaining * n) / (extra + 1));
    // Snap to just after a paragraph so ads never split a list from its heading.
    const after = paragraphIndexes.find((i) => i + 1 >= target && i + 1 < blocks.length);
    if (after !== undefined) positions.add(after + 1);
  }

  const result: Block[] = [];
  blocks.forEach((block, i) => {
    if (positions.has(i) && result.at(-1)?.type !== 'ad') result.push({ type: 'ad' });
    result.push(block);
  });
  return result;
}
