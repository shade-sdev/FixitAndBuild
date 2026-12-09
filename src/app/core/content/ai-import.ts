/**
 * Reads a post an outside AI wrote (format: ai-prompts.ts / docs/content-format.md), swaps its image
 * placeholders for real images, and lets AI Writer move images around before the draft is made.
 * Everything ends in validateBlocks, so pasted JSON can never put anything unsafe into a post.
 */
import type { Block, ImageRef, PostSeo } from '../models/content';
import { stripInline } from './inline-markdown';
import { slugify } from './post-layout';
import { validateBlocks, validateImage } from './post-rules';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

export type Confidence = 'high' | 'medium' | 'low';

export interface Placement {
  ref: string;
  reason: string;
  confidence: Confidence;
}

/** An image the AI asked for. */
export interface ImageSlot {
  ref: string;
  alt: string;
  /** Where it goes, for people: "Hero image", "Block 4 (image)", "Step 2: Sand the edge". */
  where: string;
}

export interface AiPost {
  title: string;
  subtitle: string;
  excerpt: string;
  category: string;
  tags: string[];
  seo: PostSeo;
  /** Hero and blocks as pasted, placeholders and all. */
  hero: unknown;
  blocks: unknown[];
  slots: ImageSlot[];
  placements: Placement[];
}

export type ParseResult = { ok: true; post: AiPost } | { ok: false; error: string };

/** Accepts the JSON alone, or wrapped in a ```json fence or a sentence or two of chat. */
export function parseAiPost(input: string): ParseResult {
  const text = input.trim();
  if (!text) return { ok: false, error: 'Paste the AI’s answer first.' };
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start < 0 || end <= start) {
    return {
      ok: false,
      error: 'There’s no JSON in that answer. Ask the AI to reply with the JSON object only.',
    };
  }
  let data: unknown;
  try {
    data = JSON.parse(text.slice(start, end + 1));
  } catch (err) {
    const detail = err instanceof Error ? err.message.replace(/^JSON\.parse: /, '') : '';
    return {
      ok: false,
      error: `The JSON is broken${detail ? ` (${detail})` : ''}. The answer may have been cut off: ask the AI to send the complete JSON again.`,
    };
  }
  if (!isObj(data)) return { ok: false, error: 'Expected one JSON object for the post.' };
  if (!Array.isArray(data['blocks']))
    return { ok: false, error: 'The JSON has no "blocks" list, so there’s no post body.' };
  return { ok: true, post: readPost(data) };
}

const SCHEMA_TYPES = ['BlogPosting', 'HowTo', 'Review'] as const;

function readPost(data: Obj): AiPost {
  const seoIn = isObj(data['seo']) ? data['seo'] : {};
  const seo: PostSeo = {};
  if (str(seoIn['title'], 120)) seo.title = str(seoIn['title'], 120);
  if (str(seoIn['description'], 320)) seo.description = str(seoIn['description'], 320);
  if (str(seoIn['focusKeyword'], 100)) seo.focusKeyword = str(seoIn['focusKeyword'], 100);
  const schema = SCHEMA_TYPES.find((s) => s === seoIn['schemaType']);
  if (schema) seo.schemaType = schema;

  const blocks = data['blocks'] as unknown[];
  const placements = Array.isArray(data['placements'])
    ? data['placements'].filter(isObj).map((p) => ({
        ref: str(p['ref'], 100),
        reason: str(p['reason'], 400),
        confidence:
          (['high', 'medium', 'low'] as const).find((c) => c === p['confidence']) ?? 'medium',
      }))
    : [];

  return {
    title: str(data['title'], 200),
    subtitle: str(data['subtitle'], 400),
    excerpt: str(data['excerpt'], 400),
    category: slugify(str(data['category'], 80)),
    tags: Array.isArray(data['tags'])
      ? [...new Set(data['tags'].map((t) => str(t, 60).replace(/-/g, ' ')).filter(Boolean))].slice(
          0,
          20,
        )
      : [],
    seo,
    hero: data['hero'],
    blocks,
    slots: findSlots(data['hero'], blocks),
    placements: placements.filter((p) => p.ref),
  };
}

function placeholderRef(v: unknown): string {
  return isObj(v) && typeof v['ref'] === 'string' && !v['src'] ? v['ref'].trim().slice(0, 100) : '';
}

function findSlots(hero: unknown, blocks: unknown[]): ImageSlot[] {
  const slots: ImageSlot[] = [];
  const add = (v: unknown, where: string) => {
    const ref = placeholderRef(v);
    if (ref && !slots.some((s) => s.ref === ref))
      slots.push({ ref, alt: str((v as Obj)['alt'], 300), where });
  };
  add(hero, 'Hero image');
  blocks.forEach((b, i) => {
    if (!isObj(b)) return;
    const n = `Block ${i + 1}`;
    if (b['type'] === 'image') add(b['image'], `${n} (image)`);
    if (b['type'] === 'gallery' && Array.isArray(b['images']))
      b['images'].forEach((img) => add(img, `${n} (gallery)`));
    if (b['type'] === 'steps' && Array.isArray(b['steps'])) {
      b['steps'].forEach(
        (s, j) =>
          isObj(s) &&
          add(s['image'], `Step ${j + 1}${str(s['title'], 60) ? `: ${str(s['title'], 60)}` : ''}`),
      );
    }
    if (b['type'] === 'product') add(b['image'], `${n} (product)`);
    if (b['type'] === 'video') add(b['poster'], `${n} (video poster)`);
  });
  return slots;
}

/** File name or ref → comparable key: "Sanding_the-Edge.jpg" → "sanding-the-edge". */
export function refKey(name: string): string {
  return slugify(name.replace(/\.[a-z0-9]{2,5}$/i, ''));
}

/** Pairs refs with files whose names match (exactly, then by prefix like "hero-2024.jpg"). */
export function matchFiles<T extends { filename: string }>(
  refs: string[],
  files: T[],
): Map<string, T> {
  const out = new Map<string, T>();
  const free = [...files];
  const take = (ref: string, test: (key: string, refK: string) => boolean) => {
    if (out.has(ref)) return;
    const i = free.findIndex((f) => test(refKey(f.filename), refKey(ref)));
    if (i >= 0) out.set(ref, free.splice(i, 1)[0]!);
  };
  refs.forEach((r) => take(r, (k, rk) => k === rk));
  refs.forEach((r) =>
    take(r, (k, rk) => !!rk && (k.startsWith(rk + '-') || rk.startsWith(k + '-'))),
  );
  return out;
}

export interface Resolved {
  hero: ImageRef | null;
  blocks: Block[];
  /** Blocks that couldn't be used, from validateBlocks. */
  errors: string[];
}

/**
 * Replaces each placeholder with its image (keeping the AI's alt text and caption when it wrote one)
 * and validates the result. Placeholders without an image are dropped, as validateBlocks drops
 * images without an address.
 */
export function resolveImages(
  post: Pick<AiPost, 'hero' | 'blocks'>,
  images: ReadonlyMap<string, ImageRef>,
): Resolved {
  const fill = (v: unknown): unknown => {
    const ref = placeholderRef(v);
    if (!ref) return v;
    const image = images.get(ref);
    if (!image) return undefined;
    const o = v as Obj;
    return {
      ...image,
      alt: str(o['alt'], 300) || image.alt,
      ...(str(o['caption'], 500) ? { caption: str(o['caption'], 500) } : {}),
    };
  };
  const blocks = post.blocks.map((b) => {
    if (!isObj(b)) return b;
    switch (b['type']) {
      case 'image':
        return { ...b, image: fill(b['image']) };
      case 'gallery':
        return { ...b, images: Array.isArray(b['images']) ? b['images'].map(fill) : b['images'] };
      case 'steps':
        return {
          ...b,
          steps: Array.isArray(b['steps'])
            ? b['steps'].map((s) => (isObj(s) ? { ...s, image: fill(s['image']) } : s))
            : b['steps'],
        };
      case 'product':
        return { ...b, image: fill(b['image']) };
      case 'video':
        return { ...b, poster: fill(b['poster']) };
      default:
        return b;
    }
  });
  const result = validateBlocks(blocks);
  // Missing photos are reported on their own (as unmatched images), not as broken blocks.
  const errors = result.errors.filter((e) => !/\(image\): choose an image\.$/.test(e));
  return { hero: validateImage(fill(post.hero)), blocks: result.blocks, errors };
}

// ── Photos still to add ──────────────────────────────────────────────────────

const PENDING = '/__pending/';

/**
 * Stand-in for a photo the AI asked for that nobody has given yet. It keeps the spot in the post (so it
 * can be moved like any photo) and is swapped for the real image, or dropped by withoutPending().
 */
export function pendingImage(ref: string, alt: string): ImageRef {
  return { src: PENDING + encodeURIComponent(ref), alt };
}

export function isPending(src: string): boolean {
  return src.startsWith(PENDING);
}

/** Swaps one image for another wherever it is, keeping the alt text and caption the AI wrote for that spot. */
export function replaceImage(
  oldSrc: string,
  image: ImageRef,
  hero: ImageRef | null,
  blocks: Block[],
): { hero: ImageRef | null; blocks: Block[] } {
  const swap = (img: ImageRef): ImageRef =>
    img.src !== oldSrc
      ? img
      : {
          ...image,
          alt: img.alt || image.alt,
          ...(img.caption ? { caption: img.caption } : {}),
        };
  const swapOpt = (img: ImageRef | undefined) => (img ? swap(img) : img);
  return {
    hero: hero ? swap(hero) : null,
    blocks: blocks.map((b): Block => {
      switch (b.type) {
        case 'image':
          return { ...b, image: swap(b.image) };
        case 'gallery':
          return { ...b, images: b.images.map(swap) };
        case 'steps':
          return { ...b, steps: b.steps.map((st) => (st.image ? { ...st, image: swap(st.image) } : st)) };
        case 'product':
          return b.image ? { ...b, image: swapOpt(b.image) } : b;
        case 'video':
          return b.poster ? { ...b, poster: swapOpt(b.poster) } : b;
        default:
          return b;
      }
    }),
  };
}

/** The post without the photos still to add (what gets saved). */
export function withoutPending(
  hero: ImageRef | null,
  blocks: Block[],
): { hero: ImageRef | null; blocks: Block[] } {
  let next = { hero, blocks };
  const pending = new Set<string>();
  if (hero && isPending(hero.src)) pending.add(hero.src);
  for (const b of blocks) for (const img of blockImages(b)) if (isPending(img.src)) pending.add(img.src);
  for (const src of pending) next = moveImage({ src, alt: '' }, { to: 'none' }, next.hero, next.blocks);
  return next;
}

// ── Moving images ─────────────────────────────────────────────────────────────

/** "hero", "block:3" (an image block or an image inside block 3), or "none". */
export type ImageSpot = 'hero' | `block:${number}` | 'none';

export function spotOf(src: string, hero: ImageRef | null, blocks: Block[]): ImageSpot {
  if (hero?.src === src) return 'hero';
  const i = blocks.findIndex((b) => blockImages(b).some((img) => img.src === src));
  return i >= 0 ? `block:${i}` : 'none';
}

function blockImages(b: Block): ImageRef[] {
  if (b.type === 'image') return [b.image];
  if (b.type === 'gallery') return b.images;
  if (b.type === 'steps') return b.steps.flatMap((s) => (s.image ? [s.image] : []));
  if (b.type === 'product' && b.image) return [b.image];
  if (b.type === 'video' && b.poster) return [b.poster];
  return [];
}

/** Takes an image out of one block: what's left of it (an image block disappears with its image). */
function withoutImage(src: string, b: Block): Block[] {
  switch (b.type) {
    case 'image':
      return b.image.src === src ? [] : [b];
    case 'gallery': {
      const images = b.images.filter((i) => i.src !== src);
      if (images.length === b.images.length) return [b];
      if (images.length >= 2) return [{ ...b, images }];
      return images.map((image) => ({ type: 'image', image }));
    }
    case 'steps':
      return [
        {
          ...b,
          steps: b.steps.map((s) => (s.image?.src === src ? { title: s.title, text: s.text } : s)),
        },
      ];
    case 'product':
      return [b.image?.src === src ? { ...b, image: undefined } : b].map(dropUndefined);
    case 'video':
      return [b.poster?.src === src ? { ...b, poster: undefined } : b].map(dropUndefined);
    default:
      return [b];
  }
}

function dropUndefined<T extends object>(o: T): T {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as T;
}

/**
 * Moves an image: to the hero (the old hero leaves the post), after block `after` as its own image
 * block (index into the blocks before the move), or out of the post.
 */
export function moveImage(
  image: ImageRef,
  target: { to: 'hero' } | { to: 'after'; index: number } | { to: 'none' },
  hero: ImageRef | null,
  blocks: Block[],
): { hero: ImageRef | null; blocks: Block[] } {
  const parts = blocks.map((b) => withoutImage(image.src, b));
  const next = parts.flat();
  if (target.to === 'hero') return { hero: image, blocks: next };
  const nextHero = hero?.src === image.src ? null : hero;
  if (target.to === 'after') {
    // After whatever is left of the anchor block (nothing, if the anchor was this image's own block).
    const at = parts.slice(0, target.index + 1).reduce((n, p) => n + p.length, 0);
    next.splice(at, 0, { type: 'image', image });
  }
  return { hero: nextHero, blocks: next };
}

/** Short label for a block in "place after" menus. */
export function blockLabel(b: Block, i: number): string {
  const cut = (s: string) => (s.length > 60 ? s.slice(0, 57) + '…' : s);
  const n = `${i + 1}.`;
  switch (b.type) {
    case 'heading':
      return `${n} Heading: ${cut(b.text)}`;
    case 'paragraph':
      return `${n} Paragraph: ${cut(stripInline(b.text))}`;
    case 'steps':
      return `${n} Steps${b.title ? `: ${cut(b.title)}` : ''}`;
    case 'image':
      return `${n} Image: ${cut(b.image.alt || 'no description')}`;
    case 'list':
    case 'checklist':
    case 'keyTakeaways':
    case 'faq':
    case 'table':
      return `${n} ${b.type === 'keyTakeaways' ? 'Key takeaways' : b.type === 'faq' ? 'FAQ' : b.type[0]!.toUpperCase() + b.type.slice(1)}${b.title ? `: ${cut(b.title)}` : ''}`;
    default:
      return `${n} ${b.type[0]!.toUpperCase() + b.type.slice(1)}`;
  }
}
