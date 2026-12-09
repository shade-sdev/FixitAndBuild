import { describe, expect, it } from 'vitest';

import { LiveCampaign } from '../models/settings';
import { eligible, pickCampaign, seenFor } from './ad-pick';

const camp = (id: string, extra: Partial<LiveCampaign> = {}): LiveCampaign => ({
  id,
  advertiser: 'A',
  placements: ['rectangle'],
  categories: [],
  freqCap: 0,
  weight: 1,
  creative: { headline: 'H', body: '', cta: 'Go', url: 'https://example.com', image: null },
  ...extra,
});

describe('eligible', () => {
  it('matches placement, category targeting and frequency cap', () => {
    const list = [
      camp('all'),
      camp('banner', { placements: ['leaderboard'] }),
      camp('tools', { categories: ['tools'] }),
      camp('capped', { freqCap: 2 }),
    ];
    expect(eligible(list, 'rectangle', null, {}).map((c) => c.id)).toEqual(['all', 'capped']);
    expect(eligible(list, 'rectangle', 'tools', { capped: 2 }).map((c) => c.id)).toEqual(['all', 'tools']);
    expect(eligible(list, 'leaderboard', 'tools', {}).map((c) => c.id)).toEqual(['banner']);
  });
});

describe('pickCampaign', () => {
  it('follows weights', () => {
    const list = [camp('a', { weight: 1 }), camp('b', { weight: 3 })];
    expect(pickCampaign(list, new Set(), () => 0.1)?.id).toBe('a');
    expect(pickCampaign(list, new Set(), () => 0.5)?.id).toBe('b');
    expect(pickCampaign([], new Set())).toBeNull();
  });

  it('avoids repeating an ad on one page while others are available', () => {
    const list = [camp('a', { weight: 10 }), camp('b')];
    expect(pickCampaign(list, new Set(['a']), () => 0)?.id).toBe('b');
    expect(pickCampaign([camp('a')], new Set(['a']), () => 0)?.id).toBe('a');
  });
});

describe('seenFor', () => {
  it('starts over on a new day or bad data', () => {
    expect(seenFor({ day: '2026-12-09', counts: { a: 2 } }, '2026-12-09').counts).toEqual({ a: 2 });
    expect(seenFor({ day: '2026-12-08', counts: { a: 2 } }, '2026-12-09').counts).toEqual({});
    expect(seenFor('junk', '2026-12-09').counts).toEqual({});
  });
});
