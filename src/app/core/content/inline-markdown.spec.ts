import { parseInline, safeHref, stripInline } from './inline-markdown';

describe('parseInline', () => {
  it('returns plain text as one segment', () => {
    expect(parseInline('Just text')).toEqual([{ kind: 'text', text: 'Just text' }]);
  });

  it('parses bold, italic, code and links in order', () => {
    expect(parseInline('Use **18/2** cord, *never* `zip`, see [guide](/posts/x).')).toEqual([
      { kind: 'text', text: 'Use ' },
      { kind: 'strong', text: '18/2' },
      { kind: 'text', text: ' cord, ' },
      { kind: 'em', text: 'never' },
      { kind: 'text', text: ' ' },
      { kind: 'code', text: 'zip' },
      { kind: 'text', text: ', see ' },
      { kind: 'link', text: 'guide', href: '/posts/x', external: false, sponsored: false },
      { kind: 'text', text: '.' },
    ]);
  });

  it('marks absolute links as external', () => {
    expect(parseInline('[Shop](https://example.com)')[0]).toEqual({
      kind: 'link',
      text: 'Shop',
      href: 'https://example.com',
      external: true,
      sponsored: false,
    });
  });

  it('marks shop and affiliate links as sponsored', () => {
    expect(parseInline('[drill](https://amzn.to/3abc)')[0]).toMatchObject({ kind: 'link', sponsored: true });
  });

  it('keeps unsafe links as literal text', () => {
    expect(parseInline('[x](javascript:alert(1))')[0].kind).toBe('text');
  });

  it('does not treat a lone asterisk as italic', () => {
    expect(parseInline('5 * 3 = 15')).toEqual([{ kind: 'text', text: '5 * 3 = 15' }]);
  });
});

describe('safeHref', () => {
  it('rejects protocol-relative and script URLs', () => {
    expect(safeHref('//evil.com')).toBeNull();
    expect(safeHref('javascript:alert(1)')).toBeNull();
    expect(safeHref('data:text/html,hi')).toBeNull();
  });
});

describe('stripInline', () => {
  it('removes formatting markers', () => {
    expect(stripInline('A **bold** [link](/x) and `code`')).toBe('A bold link and code');
  });
});
