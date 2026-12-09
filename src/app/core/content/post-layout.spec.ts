import { Block } from '../models/content';
import { placeAds, readMinutes, slugify, tableOfContents, withHeadingIds } from './post-layout';

const p = (text = 'word'): Block => ({ type: 'paragraph', text });

describe('slugify', () => {
  it('builds URL-safe slugs', () => {
    expect(slugify('Inspecting the brass shell & socket!')).toBe('inspecting-the-brass-shell-and-socket');
    expect(slugify('Café Déjà vu')).toBe('cafe-deja-vu');
  });
});

describe('withHeadingIds / tableOfContents', () => {
  it('generates unique ids and a toc', () => {
    const blocks = withHeadingIds([
      { type: 'heading', level: 2, text: 'Tools' },
      { type: 'heading', level: 3, text: 'Tools' },
      { type: 'faq', items: [] },
    ]);
    expect(tableOfContents(blocks)).toEqual([
      { id: 'tools', text: 'Tools', level: 2 },
      { id: 'tools-2', text: 'Tools', level: 3 },
      { id: 'faq', text: 'Frequently asked questions', level: 2 },
    ]);
  });
});

describe('readMinutes', () => {
  it('rounds to at least one minute', () => {
    expect(readMinutes([p('short')])).toBe(1);
    expect(readMinutes([p(Array(690).fill('w').join(' '))])).toBe(3);
  });
});

describe('placeAds', () => {
  const body: Block[] = [p(), p(), p(), { type: 'heading', level: 2, text: 'H' }, p(), p(), p(), p(), p(), p()];

  it('inserts the first ad after the third paragraph', () => {
    const result = placeAds(body, undefined);
    expect(result[3]).toEqual({ type: 'ad' });
    expect(result.filter((b) => b.type === 'ad')).toHaveLength(2);
  });

  it('never puts two ads next to each other or at the end', () => {
    const result = placeAds(body, { inArticle: 4 });
    result.forEach((b, i) => {
      if (b.type === 'ad') expect(result[i + 1]?.type).not.toBe('ad');
    });
    expect(result.at(-1)?.type).not.toBe('ad');
  });

  it('removes all ads when disabled', () => {
    const withAd: Block[] = [p(), { type: 'ad' }, p()];
    expect(placeAds(withAd, { disabled: true })).toEqual([p(), p()]);
  });

  it('respects manually placed ads', () => {
    const manual: Block[] = [p(), { type: 'ad' }, p(), p(), p()];
    expect(placeAds(manual, undefined)).toEqual(manual);
  });

  it('skips short posts', () => {
    expect(placeAds([p(), p()], undefined)).toEqual([p(), p()]);
  });
});
