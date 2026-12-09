import { describe, expect, it } from 'vitest';

import { publishProblems, safeUrl, seoReport, validateBlocks } from './post-rules';

describe('validateBlocks', () => {
  it('keeps well-formed blocks and drops unknown fields', () => {
    const { blocks, errors } = validateBlocks([
      { type: 'paragraph', text: '  Hello  ', extra: 'x' },
      { type: 'heading', level: 3, text: 'Tools' },
    ]);
    expect(errors).toEqual([]);
    expect(blocks).toEqual([
      { type: 'paragraph', text: 'Hello' },
      { type: 'heading', level: 3, text: 'Tools' },
    ]);
  });

  it('reports blocks it cannot use, with their position', () => {
    const { blocks, errors } = validateBlocks([{ type: 'image', image: { src: 'javascript:alert(1)', alt: 'x' } }, { type: 'nope' }]);
    expect(blocks).toEqual([]);
    expect(errors[0]).toContain('Block 1 (image)');
    expect(errors[1]).toContain('unknown type');
  });

  it('rejects a body that is not a list', () => {
    expect(validateBlocks({}).errors.length).toBe(1);
  });
});

describe('safeUrl', () => {
  it('allows https and site paths only', () => {
    expect(safeUrl('https://example.com/a.jpg')).toBe('https://example.com/a.jpg');
    expect(safeUrl('/posts/x')).toBe('/posts/x');
    expect(safeUrl('//evil.com')).toBeNull();
    expect(safeUrl('data:text/html,hi')).toBeNull();
  });
});

describe('publishProblems and seoReport', () => {
  const ready = {
    title: 'How to rewire a vintage brass lamp safely',
    slug: 'rewire-brass-lamp',
    excerpt: 'Swap brittle rubber insulation for cloth-covered wire in thirty minutes with three hand tools.',
    categorySlug: 'diy-repairs',
    hero: { src: 'https://x.test/a.jpg', alt: 'A brass lamp' },
    blocks: [{ type: 'paragraph' as const, text: 'To rewire a brass lamp, start by unplugging it. See [tools](/tag/tools).' }],
    seo: { focusKeyword: 'brass lamp' },
  };

  it('is ready to publish when the essentials are there', () => {
    expect(publishProblems(ready)).toEqual([]);
  });

  it('lists what is missing', () => {
    const problems = publishProblems({ ...ready, title: '', hero: { src: 'https://x.test/a.jpg', alt: '' } });
    expect(problems).toContain('Add a title.');
    expect(problems.some((p) => p.includes('alt text'))).toBe(true);
  });

  it('scores keyword placement and flags missing alt text', () => {
    const good = seoReport(ready);
    const bad = seoReport({ ...ready, hero: { src: 'https://x.test/a.jpg', alt: '' }, seo: {} });
    expect(good.checks.find((c) => c.id === 'keyword-title')?.status).toBe('pass');
    expect(good.checks.find((c) => c.id === 'internal-link')?.status).toBe('pass');
    expect(bad.checks.find((c) => c.id === 'alt')?.status).toBe('fail');
    expect(bad.score).toBeLessThan(good.score);
  });
});
