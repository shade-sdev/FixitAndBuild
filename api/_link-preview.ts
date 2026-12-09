// Product link preview for the editor: reads a shop page's Open Graph tags, JSON-LD Product data and a
// few shop-specific fallbacks (Amazon), so a product card can be filled from a pasted link. Also
// fetches the product photo so the browser can add it to the media library like any upload.
//
// Staff-only, but the server still fetches addresses people type, so every hop (redirects included)
// must be https on the default port and resolve to a public IP address.
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

import type { LinkPreview, LinkPreviewImage } from '../src/app/core/models/admin.js';
import { storeOf } from '../src/app/core/content/stores.js';
import { HttpError } from './_http.js';

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

const PAGE_MAX_BYTES = 2 * 1024 * 1024;
const IMAGE_MAX_BYTES = 8 * 1024 * 1024;
const TIMEOUT_MS = 8000;
const MAX_REDIRECTS = 5;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'];

const HEADERS = {
  // Many shops only send product data to browsers.
  'user-agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  'accept-language': 'en-US,en;q=0.9',
};

// ── Safe fetching ────────────────────────────────────────────────────────────

function privateV4(ip: string): boolean {
  const [a = 0, b = 0] = ip.split('.').map(Number);
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 100 && b >= 64 && b <= 127) ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 198 && (b === 18 || b === 19)) ||
    a >= 224
  );
}

export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) return privateV4(ip);
  const v6 = ip.toLowerCase();
  const mapped = v6.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapped) return privateV4(mapped[1]!);
  return (
    v6 === '::' ||
    v6 === '::1' ||
    /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(v6) ||
    v6.startsWith('64:ff9b:')
  );
}

async function assertPublic(url: URL): Promise<void> {
  if (url.protocol !== 'https:') throw new HttpError(422, 'Use an https:// link.');
  if (url.port && url.port !== '443') throw new HttpError(422, 'That link uses an unusual port.');
  if (url.username || url.password)
    throw new HttpError(422, 'Links with a username or password aren’t allowed.');
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host)
    ? [{ address: host }]
    : await lookup(host, { all: true }).catch(() => []);
  if (!addresses.length) throw new HttpError(422, `${host} couldn’t be found. Check the link.`);
  if (addresses.some((a) => isPrivateAddress(a.address)))
    throw new HttpError(422, 'That link points to a private network.');
}

/** GET with redirects followed by hand, so every hop is checked. Returns the final URL too. */
async function safeGet(start: string, accept: string): Promise<{ res: Response; url: URL }> {
  let url: URL;
  try {
    url = new URL(start);
  } catch {
    throw new HttpError(422, 'That isn’t a valid link.');
  }
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    await assertPublic(url);
    const res = await fetch(url, {
      headers: { ...HEADERS, accept },
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).catch((err: unknown) => {
      const timeout = err instanceof Error && err.name === 'TimeoutError';
      throw new HttpError(
        502,
        timeout ? 'The shop took too long to answer.' : 'The shop couldn’t be reached.',
      );
    });
    const location = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && location) {
      void res.body?.cancel();
      url = new URL(location, url);
      continue;
    }
    return { res, url };
  }
  throw new HttpError(502, 'The link redirects too many times.');
}

async function readCapped(res: Response, max: number): Promise<Buffer> {
  const declared = Number(res.headers.get('content-length') ?? 0);
  if (declared > max) throw new HttpError(422, 'That file is too large.');
  const reader = res.body?.getReader();
  if (!reader) return Buffer.alloc(0);
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      void reader.cancel();
      // A page: the head (where the product data is) is enough. An image: refuse.
      if (max === PAGE_MAX_BYTES) break;
      throw new HttpError(422, 'That image is larger than 8 MB.');
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

// ── Reading the page ─────────────────────────────────────────────────────────

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
};

function decode(s: string): string {
  return s
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] === '#') {
        const code =
          e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
        return Number.isFinite(code) && code > 0 && code < 0x110000
          ? String.fromCodePoint(code)
          : m;
      }
      return ENTITIES[e.toLowerCase()] ?? m;
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function metaTags(html: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const tag of html.match(/<meta\b[^>]*>/gi) ?? []) {
    const attr = (name: string) =>
      tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)')`, 'i'));
    const key = attr('property') ?? attr('name') ?? attr('itemprop');
    const content = attr('content');
    const k = (key?.[2] ?? key?.[3] ?? '').toLowerCase();
    const v = content?.[2] ?? content?.[3];
    if (k && v !== undefined && !out.has(k)) out.set(k, decode(v));
  }
  return out;
}

function jsonLdProducts(html: string): Obj[] {
  const out: Obj[] = [];
  const visit = (v: unknown) => {
    if (Array.isArray(v)) return v.forEach(visit);
    if (!isObj(v)) return;
    const type = v['@type'];
    if (type === 'Product' || (Array.isArray(type) && type.includes('Product'))) out.push(v);
    if (v['@graph']) visit(v['@graph']);
    if (isObj(v['mainEntity'])) visit(v['mainEntity']);
  };
  for (const m of html.matchAll(
    /<script[^>]+type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi,
  )) {
    try {
      visit(JSON.parse(m[1]!.trim()));
    } catch {
      // Broken JSON-LD is common; skip it.
    }
  }
  return out;
}

const first = (v: unknown): unknown => (Array.isArray(v) ? v[0] : v);
const textOf = (v: unknown): string =>
  typeof v === 'string' ? decode(v) : typeof v === 'number' ? String(v) : '';

function imageOf(v: unknown): string {
  const f = first(v);
  return isObj(f) ? textOf(f['url'] ?? f['contentUrl']) : textOf(f);
}

const SYMBOLS: Record<string, string> = {
  USD: '$',
  EUR: '€',
  GBP: '£',
  JPY: '¥',
  INR: '₹',
  AUD: 'A$',
  CAD: 'C$',
};

function formatPrice(amount: string, currency: string): string {
  const n = Number(amount.replace(/[^\d.]/g, ''));
  if (!amount || !Number.isFinite(n) || n <= 0) return '';
  const value = n % 1 ? n.toFixed(2) : String(n);
  const cur = currency.toUpperCase();
  return SYMBOLS[cur] ? `${SYMBOLS[cur]}${value}` : cur ? `${value} ${cur}` : value;
}

function offerPrice(offers: unknown): string {
  const o = first(offers);
  if (!isObj(o)) return '';
  const spec = first(o['priceSpecification']);
  const amount = textOf(o['price'] ?? o['lowPrice'] ?? (isObj(spec) ? spec['price'] : ''));
  const currency = textOf(o['priceCurrency'] ?? (isObj(spec) ? spec['priceCurrency'] : ''));
  return formatPrice(amount, currency);
}

function absolute(src: string, base: URL): string | null {
  if (!src) return null;
  try {
    const u = new URL(src, base);
    return u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

/** Exported for tests: everything worth knowing about a product page. */
export function readProductPage(
  html: string,
  pageUrl: URL,
): Omit<LinkPreview, 'url' | 'finalUrl' | 'store'> {
  const meta = metaTags(html);
  const product = jsonLdProducts(html)[0];
  const rating = isObj(product?.['aggregateRating'])
    ? Number(textOf(product['aggregateRating']['ratingValue']))
    : NaN;

  // Amazon pages carry little Open Graph data; read the visible product box instead.
  const amazonTitle = html.match(/id="productTitle"[^>]*>([\s\S]*?)<\/span>/i)?.[1];
  const amazonImage =
    html.match(/data-old-hires="(https:[^"]+)"/i)?.[1] ??
    html.match(/"hiRes":"(https:[^"]+)"/)?.[1];
  const amazonPrice = html.match(/class="a-offscreen">([^<]{1,20})</)?.[1];
  const amazonRating = html.match(/(\d(?:[.,]\d)?) out of 5 stars/)?.[1];

  const title =
    textOf(product?.['name']) ||
    meta.get('og:title') ||
    meta.get('twitter:title') ||
    (amazonTitle ? decode(amazonTitle) : '') ||
    decode(html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
  const image =
    absolute(imageOf(product?.['image']), pageUrl) ??
    absolute(
      meta.get('og:image') ?? meta.get('og:image:secure_url') ?? meta.get('twitter:image') ?? '',
      pageUrl,
    ) ??
    absolute(amazonImage ?? '', pageUrl);
  const price =
    offerPrice(product?.['offers']) ||
    formatPrice(
      meta.get('product:price:amount') ?? meta.get('og:price:amount') ?? '',
      meta.get('product:price:currency') ?? meta.get('og:price:currency') ?? '',
    ) ||
    (amazonPrice ? decode(amazonPrice) : '');
  const stars = Number.isFinite(rating) ? rating : Number((amazonRating ?? '').replace(',', '.'));

  return {
    title: title.replace(/\s*[:|–-]\s*(Amazon\.[a-z.]+|eBay|AliExpress)\s*$/i, '').slice(0, 200),
    description: (
      meta.get('og:description') ??
      meta.get('description') ??
      textOf(product?.['description'])
    ).slice(0, 400),
    image,
    price: price.slice(0, 40) || null,
    rating: stars > 0 && stars <= 5 ? Math.round(stars * 2) / 2 : null,
    siteName: (meta.get('og:site_name') ?? '').slice(0, 80) || null,
  };
}

// ── Endpoints ────────────────────────────────────────────────────────────────

const BLOCKED_HINT =
  'The shop didn’t share the product details (big shops sometimes block automatic previews). Fill them in below; the link still works.';

export async function linkPreview(body: unknown): Promise<LinkPreview> {
  const input =
    isObj(body) && typeof body['url'] === 'string' ? body['url'].trim().slice(0, 2000) : '';
  if (!input) throw new HttpError(400, 'Paste a product link first.');
  // Shops serve a bot check now and then; one more try usually gets the real page.
  for (let attempt = 1; ; attempt++) {
    const { res, url } = await safeGet(input, 'text/html,application/xhtml+xml');
    if (res.status === 404) {
      void res.body?.cancel();
      throw new HttpError(422, 'That product page doesn’t exist (404).');
    }
    if (res.ok && !(res.headers.get('content-type') ?? '').includes('html')) {
      void res.body?.cancel();
      throw new HttpError(422, 'That link isn’t a web page.');
    }
    const html = res.ok ? (await readCapped(res, PAGE_MAX_BYTES)).toString('utf8') : '';
    if (!res.ok) void res.body?.cancel();
    const page = res.ok ? readProductPage(html, url) : null;
    if (page && !looksBlocked(html, page)) {
      return {
        url: input,
        finalUrl: url.href,
        store: storeOf(input) ?? storeOf(url.href),
        ...page,
      };
    }
    if (attempt >= 3) throw new HttpError(422, BLOCKED_HINT);
    await new Promise((r) => setTimeout(r, 500 * attempt));
  }
}

/** A bot check or an empty shell instead of the product page. */
function looksBlocked(
  html: string,
  page: { title: string; image: string | null; price: string | null },
): boolean {
  if (!page.title || /robot|captcha|sorry|access denied|error page/i.test(page.title)) return true;
  if (/validateCaptcha|opfcaptcha|captcha-delivery|px-captcha/i.test(html)) return true;
  // Just the shop's name ("Amazon.com", "eBay") and nothing else: not a product.
  return (
    !page.image &&
    !page.price &&
    /^(amazon\.[a-z.]+|ebay|aliexpress|walmart\.com)$/i.test(page.title.trim())
  );
}

export async function linkPreviewImage(body: unknown): Promise<LinkPreviewImage> {
  const input =
    isObj(body) && typeof body['url'] === 'string' ? body['url'].trim().slice(0, 2000) : '';
  if (!input) throw new HttpError(400, 'No image address.');
  const { res } = await safeGet(input, 'image/avif,image/webp,image/png,image/jpeg,image/*');
  const mime = (res.headers.get('content-type') ?? '').split(';')[0]!.trim().toLowerCase();
  if (!res.ok || !IMAGE_TYPES.includes(mime)) {
    void res.body?.cancel();
    throw new HttpError(
      422,
      'The product photo couldn’t be downloaded. Save it and upload it instead.',
    );
  }
  const data = await readCapped(res, IMAGE_MAX_BYTES);
  return { mime, data: data.toString('base64') };
}
