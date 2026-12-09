import { describe, expect, it } from 'vitest';

import { isAffiliateLink, storeOf } from './stores';

describe('storeOf', () => {
  it('recognises shops and checks the affiliate ID', () => {
    expect(storeOf('https://www.amazon.com/dp/B000?tag=fixit-20')).toEqual({
      id: 'amazon',
      name: 'Amazon',
      tagged: true,
    });
    expect(storeOf('https://www.amazon.co.uk/dp/B000')).toMatchObject({
      id: 'amazon',
      tagged: false,
      tagHelp: expect.any(String),
    });
    expect(storeOf('https://amzn.to/3abc')).toMatchObject({ id: 'amazon', tagged: true });
    expect(storeOf('https://s.click.aliexpress.com/e/_abc')).toMatchObject({
      id: 'aliexpress',
      tagged: true,
    });
    expect(storeOf('https://www.aliexpress.com/item/100.html')).toMatchObject({
      id: 'aliexpress',
      tagged: false,
    });
    expect(storeOf('https://www.ebay.com/itm/123?campid=533')).toMatchObject({
      id: 'ebay',
      tagged: true,
    });
    expect(storeOf('https://www.homedepot.com/p/123')).toEqual({
      id: 'homedepot',
      name: 'The Home Depot',
      tagged: null,
    });
    expect(storeOf('https://www.awin1.com/cread.php?x')).toMatchObject({
      id: 'network',
      tagged: true,
    });
  });

  it('ignores other sites and look-alikes', () => {
    expect(storeOf('https://example.com/amazon.com')).toBeNull();
    expect(storeOf('https://amazon.com.evil.example')).toBeNull();
    expect(storeOf('javascript:alert(1)')).toBeNull();
    expect(storeOf('/posts/x')).toBeNull();
    expect(isAffiliateLink('https://fixitandbuild.com')).toBe(false);
    expect(isAffiliateLink('https://amazon.de/dp/1')).toBe(true);
  });
});
