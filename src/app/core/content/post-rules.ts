/**
 * Rules for post content, shared by the admin API (which enforces them) and the editor (which shows
 * them as you type). Imports use .js extensions so Node can load this file from api/ as-is.
 *
 * - validateBlocks: turns untrusted JSON into well-formed blocks (unknown fields dropped, sizes
 *   capped, only safe URLs). Used on every save, and by AI Writer.
 * - publishProblems: what still blocks publishing.
 * - seoReport: the SEO checklist and a 0–100 score.
 */
import type { Block, CalloutVariant, ImageRef, PostSeo } from '../models/content.js';
import { stripInline } from './inline-markdown.js';
import { plainText, slugify } from './post-layout.js';

// ── Validation ───────────────────────────────────────────────────────────────

const SHORT = 300;
const TEXT = 10_000;
const CODE = 50_000;
const MAX_BLOCKS = 400;
const MAX_ITEMS = 100;

const CALLOUTS: readonly CalloutVariant[] = ['tip', 'warning', 'danger', 'note'];

export interface BlockValidation {
  blocks: Block[];
  /** Readable problems, e.g. "Block 4 (image): the image needs a web address." */
  errors: string[];
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

function text(v: unknown, max = TEXT): string {
  return typeof v === 'string' ? v.trim().slice(0, max) : '';
}

function optText(v: unknown, max = SHORT): string | undefined {
  return text(v, max) || undefined;
}

function texts(v: unknown, max = TEXT): string[] {
  return Array.isArray(v) ? v.slice(0, MAX_ITEMS).map((x) => text(x, max)).filter(Boolean) : [];
}

/** https URLs, or site paths ("/posts/…", storage paths). Nothing that could run script. */
export function safeUrl(v: unknown): string | null {
  const url = text(v, 2000);
  if (/^https:\/\/[^\s]+$/i.test(url) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//i.test(url)) return url;
  if (/^\/(?!\/)[^\s]*$/.test(url)) return url;
  return null;
}

function num(v: unknown, min: number, max: number): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : undefined;
}

export function validateImage(v: unknown): ImageRef | null {
  if (!isObj(v)) return null;
  const src = safeUrl(v['src']);
  if (!src) return null;
  const image: ImageRef = { src, alt: text(v['alt'], SHORT) };
  const caption = optText(v['caption'], 500);
  const credit = optText(v['credit']);
  const width = num(v['width'], 1, 20_000);
  const height = num(v['height'], 1, 20_000);
  if (caption) image.caption = caption;
  if (credit) image.credit = credit;
  if (width && height) {
    image.width = Math.round(width);
    image.height = Math.round(height);
  }
  if (isObj(v['focal'])) {
    const x = num(v['focal']['x'], 0, 100);
    const y = num(v['focal']['y'], 0, 100);
    if (x !== undefined && y !== undefined && (x !== 50 || y !== 50)) image.focal = { x, y };
  }
  return image;
}

function validateBlock(raw: unknown, problem: (msg: string) => void): Block | null {
  if (!isObj(raw)) return problem('is not a block.'), null;
  switch (raw['type']) {
    case 'paragraph': {
      const t = text(raw['text']);
      if (!t) return null; // empty paragraphs are dropped silently
      return raw['dropCap'] === true ? { type: 'paragraph', text: t, dropCap: true } : { type: 'paragraph', text: t };
    }
    case 'heading': {
      const t = text(raw['text'], SHORT);
      if (!t) return problem('the heading is empty.'), null;
      const id = typeof raw['id'] === 'string' ? slugify(raw['id']) : '';
      return { type: 'heading', level: raw['level'] === 3 ? 3 : 2, text: t, ...(id ? { id } : {}) };
    }
    case 'image': {
      const image = validateImage(raw['image']);
      if (!image) return problem('choose an image.'), null;
      return { type: 'image', image, ...(raw['layout'] === 'wide' ? { layout: 'wide' as const } : {}) };
    }
    case 'gallery': {
      const images = Array.isArray(raw['images'])
        ? raw['images'].slice(0, 24).map(validateImage).filter((i): i is ImageRef => !!i)
        : [];
      if (images.length < 2) return problem('a gallery needs at least two images.'), null;
      return { type: 'gallery', images, ...(optText(raw['caption'], 500) ? { caption: text(raw['caption'], 500) } : {}) };
    }
    case 'video': {
      const url = safeUrl(raw['url']);
      if (!url) return problem('add a YouTube link or video file address.'), null;
      const poster = validateImage(raw['poster']);
      return {
        type: 'video',
        url,
        title: text(raw['title'], SHORT) || 'Video',
        ...(poster ? { poster } : {}),
        ...(optText(raw['caption'], 500) ? { caption: text(raw['caption'], 500) } : {}),
        ...(optText(raw['duration'], 10) ? { duration: text(raw['duration'], 10) } : {}),
      };
    }
    case 'quote': {
      const t = text(raw['text']);
      if (!t) return problem('the quote is empty.'), null;
      return { type: 'quote', text: t, ...(optText(raw['cite']) ? { cite: text(raw['cite'], SHORT) } : {}) };
    }
    case 'callout': {
      const t = text(raw['text']);
      if (!t) return problem('the callout is empty.'), null;
      const variant = CALLOUTS.includes(raw['variant'] as CalloutVariant) ? (raw['variant'] as CalloutVariant) : 'note';
      return { type: 'callout', variant, text: t, ...(optText(raw['title']) ? { title: text(raw['title'], SHORT) } : {}) };
    }
    case 'list': {
      const items = texts(raw['items']);
      if (!items.length) return problem('the list has no items.'), null;
      return {
        type: 'list',
        style: raw['style'] === 'numbered' ? 'numbered' : 'bullet',
        items,
        ...(optText(raw['title']) ? { title: text(raw['title'], SHORT) } : {}),
      };
    }
    case 'checklist': {
      const items = texts(raw['items']);
      if (!items.length) return problem('the checklist has no items.'), null;
      return { type: 'checklist', title: text(raw['title'], SHORT) || 'What you’ll need', items };
    }
    case 'keyTakeaways': {
      const items = texts(raw['items']);
      if (!items.length) return problem('add at least one takeaway.'), null;
      return { type: 'keyTakeaways', items, ...(optText(raw['title']) ? { title: text(raw['title'], SHORT) } : {}) };
    }
    case 'steps': {
      const steps = Array.isArray(raw['steps'])
        ? raw['steps']
            .slice(0, MAX_ITEMS)
            .filter(isObj)
            .map((s) => {
              const image = validateImage(s['image']);
              return { title: text(s['title'], SHORT), text: text(s['text']), ...(image ? { image } : {}) };
            })
            .filter((s) => s.title || s.text)
        : [];
      if (!steps.length) return problem('add at least one step.'), null;
      return { type: 'steps', steps, ...(optText(raw['title']) ? { title: text(raw['title'], SHORT) } : {}) };
    }
    case 'table': {
      const headers = Array.isArray(raw['headers']) ? raw['headers'].slice(0, 12).map((h) => text(h, SHORT)) : [];
      if (!headers.length || headers.every((h) => !h)) return problem('the table needs column headings.'), null;
      const rows = Array.isArray(raw['rows'])
        ? raw['rows']
            .slice(0, 200)
            .filter(Array.isArray)
            .map((r: unknown[]) => headers.map((_, i) => text(r[i], 1000)))
            .filter((r) => r.some(Boolean))
        : [];
      return { type: 'table', headers, rows, ...(optText(raw['title']) ? { title: text(raw['title'], SHORT) } : {}) };
    }
    case 'prosCons': {
      const pros = texts(raw['pros'], 1000);
      const cons = texts(raw['cons'], 1000);
      if (!pros.length && !cons.length) return problem('add at least one pro or con.'), null;
      return {
        type: 'prosCons',
        pros,
        cons,
        ...(optText(raw['prosTitle']) ? { prosTitle: text(raw['prosTitle'], SHORT) } : {}),
        ...(optText(raw['consTitle']) ? { consTitle: text(raw['consTitle'], SHORT) } : {}),
      };
    }
    case 'code': {
      const code = typeof raw['code'] === 'string' ? raw['code'].replace(/\s+$/, '').slice(0, CODE) : '';
      if (!code) return problem('the code block is empty.'), null;
      return {
        type: 'code',
        code,
        ...(optText(raw['filename']) ? { filename: text(raw['filename'], 120) } : {}),
        ...(optText(raw['language']) ? { language: text(raw['language'], 30) } : {}),
      };
    }
    case 'faq': {
      const items = Array.isArray(raw['items'])
        ? raw['items']
            .slice(0, MAX_ITEMS)
            .filter(isObj)
            .map((i) => ({ question: text(i['question'], SHORT), answer: text(i['answer']) }))
            .filter((i) => i.question && i.answer)
        : [];
      if (!items.length) return problem('add at least one question with an answer.'), null;
      return { type: 'faq', items, ...(optText(raw['title']) ? { title: text(raw['title'], SHORT) } : {}) };
    }
    case 'product': {
      const name = text(raw['name'], SHORT);
      const url = safeUrl(raw['url']);
      if (!name || !url) return problem('a product needs a name and a link.'), null;
      const image = validateImage(raw['image']);
      const rating = num(raw['rating'], 0, 5);
      return {
        type: 'product',
        name,
        url,
        ...(image ? { image } : {}),
        ...(rating !== undefined ? { rating: Math.round(rating * 2) / 2 } : {}),
        ...(optText(raw['price'], 40) ? { price: text(raw['price'], 40) } : {}),
        ...(optText(raw['label'], 60) ? { label: text(raw['label'], 60) } : {}),
        ...(optText(raw['cta'], 60) ? { cta: text(raw['cta'], 60) } : {}),
        ...(optText(raw['store'], 60) ? { store: text(raw['store'], 60) } : {}),
      };
    }
    case 'divider':
      return { type: 'divider' };
    case 'ad':
      return { type: 'ad' };
    default:
      return problem(`has an unknown type "${String(raw['type']).slice(0, 30)}".`), null;
  }
}

export function validateBlocks(input: unknown): BlockValidation {
  if (!Array.isArray(input)) return { blocks: [], errors: ['The post body must be a list of blocks.'] };
  const errors: string[] = [];
  if (input.length > MAX_BLOCKS) errors.push(`A post can have at most ${MAX_BLOCKS} blocks; the rest were dropped.`);
  const blocks: Block[] = [];
  input.slice(0, MAX_BLOCKS).forEach((raw, i) => {
    const type = isObj(raw) && typeof raw['type'] === 'string' ? raw['type'] : 'block';
    const block = validateBlock(raw, (msg) => errors.push(`Block ${i + 1} (${type}): ${msg}`));
    if (block) blocks.push(block);
  });
  return { blocks, errors };
}

// ── Images in a post ─────────────────────────────────────────────────────────

/** Every image a post shows: hero first, then body images in order. */
export function postImages(hero: ImageRef | null, blocks: Block[]): ImageRef[] {
  const out: ImageRef[] = hero ? [hero] : [];
  for (const b of blocks) {
    if (b.type === 'image') out.push(b.image);
    else if (b.type === 'gallery') out.push(...b.images);
    else if (b.type === 'steps') b.steps.forEach((s) => s.image && out.push(s.image));
    else if (b.type === 'product' && b.image) out.push(b.image);
    else if (b.type === 'video' && b.poster) out.push(b.poster);
  }
  return out;
}

// ── Publishing ───────────────────────────────────────────────────────────────

export interface PostEssentials {
  title: string;
  slug: string;
  excerpt: string;
  categorySlug: string;
  hero: ImageRef | null;
  blocks: Block[];
}

export const SLUG_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;

/** Anything that stops this post from going live. Empty when it's ready. */
export function publishProblems(post: PostEssentials): string[] {
  const problems: string[] = [];
  if (!post.title.trim()) problems.push('Add a title.');
  if (!SLUG_PATTERN.test(post.slug)) problems.push('Set a URL slug (lowercase letters, numbers and hyphens).');
  if (!post.excerpt.trim()) problems.push('Write an excerpt: it’s used on cards and in search results.');
  if (!post.categorySlug) problems.push('Choose a category.');
  if (!post.hero) problems.push('Choose a hero image.');
  if (!post.blocks.some((b) => b.type !== 'ad' && b.type !== 'divider')) problems.push('Write the post body.');
  const missingAlt = postImages(post.hero, post.blocks).filter((i) => !i.alt.trim()).length;
  if (missingAlt) problems.push(`Describe ${missingAlt === 1 ? '1 image' : `${missingAlt} images`} (alt text).`);
  return problems;
}

// ── SEO ──────────────────────────────────────────────────────────────────────

export type SeoStatus = 'pass' | 'warn' | 'fail';

export interface SeoCheck {
  id: string;
  label: string;
  status: SeoStatus;
}

export interface SeoReport {
  score: number;
  checks: SeoCheck[];
  /** What search results will show. */
  title: string;
  description: string;
  words: number;
}

export interface SeoInput extends PostEssentials {
  seo: PostSeo;
}

export const SEO_TITLE_MAX = 60;
export const SEO_DESCRIPTION_MAX = 160;

const norm = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '');

function firstParagraph(blocks: Block[]): string {
  const p = blocks.find((b) => b.type === 'paragraph');
  return p && p.type === 'paragraph' ? stripInline(p.text) : '';
}

function hasInternalLink(blocks: Block[]): boolean {
  return JSON.stringify(blocks).includes('](/');
}

export function seoReport(post: SeoInput): SeoReport {
  const title = (post.seo.title || post.title).trim();
  const description = (post.seo.description || post.excerpt).trim();
  const keyword = norm(post.seo.focusKeyword?.trim() ?? '');
  const words = plainText(post.blocks).split(/\s+/).filter(Boolean).length;
  const headings = post.blocks.filter((b) => b.type === 'heading').length;
  const images = postImages(post.hero, post.blocks);
  const missingAlt = images.filter((i) => !i.alt.trim()).length;
  const slugWords = post.slug.split('-').filter(Boolean).length;
  const keywordSlug = slugify(keyword);

  const checks: (SeoCheck & { weight: number })[] = [
    {
      id: 'title',
      weight: 15,
      label: !title
        ? 'Add a title'
        : title.length > SEO_TITLE_MAX
          ? `Search title is ${title.length} characters; Google cuts it after about ${SEO_TITLE_MAX}`
          : title.length < 30
            ? `Search title is short (${title.length} characters); aim for 30–${SEO_TITLE_MAX}`
            : `Search title length is good (${title.length} characters)`,
      status: !title ? 'fail' : title.length > SEO_TITLE_MAX || title.length < 30 ? 'warn' : 'pass',
    },
    {
      id: 'description',
      weight: 15,
      label: !description
        ? 'Add a meta description or excerpt'
        : description.length > SEO_DESCRIPTION_MAX
          ? `Meta description is ${description.length} characters; keep it under ${SEO_DESCRIPTION_MAX}`
          : description.length < 70
            ? `Meta description is short (${description.length} characters); aim for 70–${SEO_DESCRIPTION_MAX}`
            : `Meta description length is good (${description.length} characters)`,
      status: !description ? 'fail' : description.length > SEO_DESCRIPTION_MAX || description.length < 70 ? 'warn' : 'pass',
    },
    {
      id: 'keyword',
      weight: 10,
      label: keyword ? 'Focus keyword is set' : 'Set a focus keyword: the phrase people search for',
      status: keyword ? 'pass' : 'warn',
    },
    {
      id: 'keyword-title',
      weight: 10,
      label: 'Focus keyword appears in the title',
      status: keyword && norm(title).includes(keyword) ? 'pass' : 'warn',
    },
    {
      id: 'keyword-slug',
      weight: 5,
      label: 'Focus keyword appears in the URL',
      status: keywordSlug && post.slug.includes(keywordSlug) ? 'pass' : 'warn',
    },
    {
      id: 'keyword-intro',
      weight: 5,
      label: 'Focus keyword appears in the first paragraph',
      status: keyword && norm(firstParagraph(post.blocks)).includes(keyword) ? 'pass' : 'warn',
    },
    {
      id: 'alt',
      weight: 15,
      label: !images.length
        ? 'Add a hero image'
        : missingAlt
          ? `${missingAlt === 1 ? '1 image is' : `${missingAlt} images are`} missing alt text`
          : 'Every image has alt text',
      status: !images.length || missingAlt ? 'fail' : 'pass',
    },
    {
      id: 'length',
      weight: 10,
      label: words >= 600 ? `${words.toLocaleString('en-US')} words` : `${words} words: aim for at least 600`,
      status: words >= 600 ? 'pass' : words >= 300 ? 'warn' : 'fail',
    },
    {
      id: 'headings',
      weight: 5,
      label: headings >= 2 ? 'Body is broken up with subheadings' : 'Add subheadings so readers can scan',
      status: headings >= 2 || words < 300 ? 'pass' : 'warn',
    },
    {
      id: 'internal-link',
      weight: 5,
      label: hasInternalLink(post.blocks) ? 'Links to another Fix It & Build page' : 'Link to a related post on this site',
      status: hasInternalLink(post.blocks) ? 'pass' : 'warn',
    },
    {
      id: 'slug',
      weight: 5,
      label: slugWords <= 6 && post.slug.length <= 60 ? 'URL is short and readable' : 'Shorten the URL to six words or fewer',
      status: !post.slug ? 'fail' : slugWords <= 6 && post.slug.length <= 60 ? 'pass' : 'warn',
    },
  ];

  const total = checks.reduce((n, c) => n + c.weight, 0);
  const earned = checks.reduce((n, c) => n + (c.status === 'pass' ? c.weight : c.status === 'warn' ? c.weight / 3 : 0), 0);
  return {
    score: Math.round((earned / total) * 100),
    checks: checks.map(({ id, label, status }) => ({ id, label, status })),
    title,
    description,
    words,
  };
}
