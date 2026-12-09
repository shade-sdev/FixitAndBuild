import { describe, expect, it } from 'vitest';

import type { Block, ImageRef } from '../models/content';
import {
  isPending,
  matchFiles,
  moveImage,
  parseAiPost,
  pendingImage,
  refKey,
  replaceImage,
  resolveImages,
  spotOf,
  withoutPending,
} from './ai-import';
import { writerPrompt } from './ai-prompts';

const sample = {
  title: 'Fix a wobbly chair',
  excerpt: 'Glue, clamp, done.',
  category: 'DIY Repairs',
  tags: ['wood-glue', 'chairs', 'chairs'],
  hero: { ref: 'hero', alt: 'A wobbly chair' },
  seo: { title: 'Fix a wobbly chair', schemaType: 'HowTo', extra: 1 },
  blocks: [
    { type: 'paragraph', text: 'Intro', dropCap: true },
    { type: 'image', image: { ref: 'glue', alt: 'Gluing a joint' } },
    {
      type: 'steps',
      steps: [{ title: 'Clamp', text: 'Clamp it', image: { ref: 'clamp', alt: 'Clamped leg' } }],
    },
    { type: 'image', image: { ref: 'missing', alt: 'Never uploaded' } },
  ],
  placements: [
    { ref: 'glue', reason: 'Shows the glue step', confidence: 'high' },
    { reason: 'no ref' },
  ],
};

describe('parseAiPost', () => {
  it('reads JSON wrapped in a code fence and chat text', () => {
    const r = parseAiPost(
      'Sure! Here it is:\n```json\n' + JSON.stringify(sample) + '\n```\nEnjoy.',
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.post.category).toBe('diy-repairs');
    expect(r.post.tags).toEqual(['wood glue', 'chairs']);
    expect(r.post.seo).toEqual({ title: 'Fix a wobbly chair', schemaType: 'HowTo' });
    expect(r.post.slots.map((s) => [s.ref, s.where])).toEqual([
      ['hero', 'Hero image'],
      ['glue', 'Block 2 (image)'],
      ['clamp', 'Step 1: Clamp'],
      ['missing', 'Block 4 (image)'],
    ]);
    expect(r.post.placements).toEqual([
      { ref: 'glue', reason: 'Shows the glue step', confidence: 'high' },
    ]);
  });

  it('explains broken or missing JSON', () => {
    expect(parseAiPost('')).toEqual({ ok: false, error: 'Paste the AI’s answer first.' });
    expect(parseAiPost('no json here').ok).toBe(false);
    const cut = parseAiPost(JSON.stringify(sample).slice(0, -20) + '}');
    expect(cut.ok).toBe(false);
    expect(!cut.ok && cut.error).toMatch(/cut off/);
    expect(parseAiPost('{"title":"x"}')).toEqual({
      ok: false,
      error: expect.stringMatching(/"blocks"/),
    });
  });
});

describe('matchFiles', () => {
  it('matches file names to refs, exactly first, then by prefix', () => {
    expect(refKey('Sanding_The Edge.JPG')).toBe('sanding-the-edge');
    const files = [
      { filename: 'hero-final.jpg' },
      { filename: 'glue.webp' },
      { filename: 'other.png' },
    ];
    const m = matchFiles(['hero', 'glue', 'clamp'], files);
    expect(m.get('hero')?.filename).toBe('hero-final.jpg');
    expect(m.get('glue')?.filename).toBe('glue.webp');
    expect(m.has('clamp')).toBe(false);
  });
});

describe('resolveImages', () => {
  it('fills placeholders, keeps the AI alt text and drops unmatched images quietly', () => {
    const r = parseAiPost(JSON.stringify(sample));
    if (!r.ok) throw new Error(r.error);
    const img = (src: string): ImageRef => ({ src, alt: 'library alt', width: 800, height: 600 });
    const out = resolveImages(
      r.post,
      new Map([
        ['hero', img('/h.jpg')],
        ['glue', img('/g.jpg')],
        ['clamp', img('/c.jpg')],
      ]),
    );
    expect(out.hero).toEqual({ src: '/h.jpg', alt: 'A wobbly chair', width: 800, height: 600 });
    expect(out.blocks.map((b) => b.type)).toEqual(['paragraph', 'image', 'steps']);
    expect(out.blocks[2]).toMatchObject({
      steps: [{ image: { src: '/c.jpg', alt: 'Clamped leg' } }],
    });
    expect(out.errors).toEqual([]);
  });

  it('never lets an unsafe address through', () => {
    const out = resolveImages(
      { hero: { src: 'javascript:alert(1)', alt: 'x' }, blocks: [] },
      new Map(),
    );
    expect(out.hero).toBeNull();
  });
});

describe('moveImage', () => {
  const a: ImageRef = { src: '/a.jpg', alt: 'A' };
  const b: ImageRef = { src: '/b.jpg', alt: 'B' };
  const blocks: Block[] = [
    { type: 'heading', level: 2, text: 'One' },
    { type: 'image', image: a },
    { type: 'paragraph', text: 'Two' },
    { type: 'steps', steps: [{ title: 'S', text: 'T', image: b }] },
  ];

  it('moves an image block after another block', () => {
    const r = moveImage(a, { to: 'after', index: 2 }, null, blocks);
    expect(r.blocks.map((x) => x.type)).toEqual(['heading', 'paragraph', 'image', 'steps']);
    expect(spotOf('/a.jpg', r.hero, r.blocks)).toBe('block:2');
  });

  it('takes a step photo out and makes it the hero; the old hero leaves', () => {
    const r = moveImage(b, { to: 'hero' }, a, blocks);
    expect(r.hero).toBe(b);
    expect(r.blocks[3]).toEqual({ type: 'steps', steps: [{ title: 'S', text: 'T' }] });
  });

  it('moves the hero into the body and removes images', () => {
    const r = moveImage(a, { to: 'after', index: 0 }, a, [{ type: 'paragraph', text: 'x' }]);
    expect(r.hero).toBeNull();
    expect(r.blocks[1]).toEqual({ type: 'image', image: a });
    expect(moveImage(a, { to: 'none' }, null, blocks).blocks).toHaveLength(3);
  });
});

describe('photos the AI asked for', () => {
  const real: ImageRef = { src: 'https://cdn.example.com/clamp.jpg', alt: 'Uploaded', width: 800, height: 600 };

  it('keeps each spot with a stand-in, fills it in place with the AI alt text, and drops empty ones', () => {
    const r = parseAiPost(JSON.stringify(sample));
    if (!r.ok) throw new Error(r.error);
    const map = new Map(r.post.slots.map((s) => [s.ref, pendingImage(s.ref, s.alt)]));
    const resolved = resolveImages(r.post, map);
    expect(resolved.blocks).toHaveLength(4);
    expect(isPending(resolved.hero!.src)).toBe(true);

    const clampSrc = pendingImage('clamp', 'Clamped leg').src;
    const filled = replaceImage(clampSrc, real, resolved.hero, resolved.blocks);
    const steps = filled.blocks[2] as Extract<Block, { type: 'steps' }>;
    expect(steps.steps[0]!.image).toEqual({ ...real, alt: 'Clamped leg' });

    const saved = withoutPending(filled.hero, filled.blocks);
    expect(saved.hero).toBeNull();
    expect(saved.blocks.map((b) => b.type)).toEqual(['paragraph', 'steps']);
    expect((saved.blocks[1] as Extract<Block, { type: 'steps' }>).steps[0]!.image?.src).toBe(real.src);
  });
});

describe('writerPrompt', () => {
  const cats = [{ slug: 'diy-repairs', name: 'DIY & Repairs' }];

  it('carries the notes, photo refs and categories', () => {
    const p = writerPrompt('  Fix the chair leg.  ', [{ ref: 'glue', filename: 'glue.jpg', alt: '' }], cats, true);
    expect(p).toContain('ref "glue": file glue.jpg');
    expect(p).toContain('"placements"');
    expect(p).toContain('up to 4 more IMAGE placeholders');
    expect(p).toContain('diy-repairs (DIY & Repairs)');
    expect(p.trimEnd().endsWith('Fix the chair leg.')).toBe(true);
  });

  it('asks for photo spots only when allowed', () => {
    expect(writerPrompt('x', [], cats, true)).toContain('the hero always has one');
    expect(writerPrompt('x', [], cats, false)).toContain('set "hero" to null');
    expect(writerPrompt('x', [], cats, false)).not.toContain('"placements"');
  });
});
