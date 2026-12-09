/**
 * Shops and affiliate networks. Used by the editor (store badge, "is this link tagged?" check), the
 * link preview API (store name) and the site (affiliate links get rel="sponsored" and a disclosure).
 * Imports use .js extensions so Node can load this file from api/ as-is.
 */

export interface StoreInfo {
  id: string;
  name: string;
  /**
   * Whether the link carries an affiliate ID: true / false for shops we know how to check,
   * null when we can't tell.
   */
  tagged: boolean | null;
  /** How to get a tagged link, shown when `tagged` is false. */
  tagHelp?: string;
}

interface StoreRule {
  id: string;
  name: string;
  hosts: RegExp;
  /** Short-link hosts that always carry the affiliate ID. */
  shortHosts?: RegExp;
  tagParams?: string[];
  tagHelp?: string;
}

const STORES: StoreRule[] = [
  {
    id: 'amazon',
    name: 'Amazon',
    hosts: /(^|\.)amazon\.[a-z.]{2,6}$|(^|\.)amzn\.(to|eu|asia)$|^a\.co$/,
    shortHosts: /(^|\.)amzn\.(to|eu|asia)$|^a\.co$/,
    tagParams: ['tag'],
    tagHelp:
      'Copy the link from the SiteStripe bar on Amazon (signed in to Associates), or add ?tag=your-id.',
  },
  {
    id: 'aliexpress',
    name: 'AliExpress',
    hosts: /(^|\.)aliexpress\.(com|us|ru)$/,
    shortHosts: /^(s\.click|a)\.aliexpress\.com$/,
    tagParams: ['aff_fcid', 'aff_platform', 'aff_trace_key', 'aff_fsk'],
    tagHelp:
      'Make the link in the AliExpress Portals link generator (it starts with s.click.aliexpress.com).',
  },
  {
    id: 'ebay',
    name: 'eBay',
    hosts: /(^|\.)ebay\.[a-z.]{2,6}$|^ebay\.us$/,
    shortHosts: /^ebay\.us$|^rover\.ebay\.com$/,
    tagParams: ['campid'],
    tagHelp:
      'Use the eBay Partner Network share link (it adds campid=…), or an ebay.us short link.',
  },
  {
    id: 'walmart',
    name: 'Walmart',
    hosts: /(^|\.)walmart\.(com|ca)$/,
    shortHosts: /^goto\.walmart\.com$/,
  },
  {
    id: 'homedepot',
    name: 'The Home Depot',
    hosts: /(^|\.)homedepot\.(com|ca)$/,
    shortHosts: /^homedepot\.sjv\.io$/,
  },
  { id: 'lowes', name: 'Lowe’s', hosts: /(^|\.)lowes\.(com|ca)$/ },
  { id: 'bestbuy', name: 'Best Buy', hosts: /(^|\.)bestbuy\.(com|ca)$/ },
  { id: 'etsy', name: 'Etsy', hosts: /(^|\.)etsy\.com$/ },
  { id: 'temu', name: 'Temu', hosts: /(^|\.)temu\.com$/ },
  { id: 'banggood', name: 'Banggood', hosts: /(^|\.)banggood\.com$/ },
  { id: 'target', name: 'Target', hosts: /(^|\.)target\.com$/, shortHosts: /^goto\.target\.com$/ },
  { id: 'toolstation', name: 'Toolstation', hosts: /(^|\.)toolstation\.(com|nl|fr)$/ },
  { id: 'screwfix', name: 'Screwfix', hosts: /(^|\.)screwfix\.(com|ie)$/ },
];

/** Affiliate networks: links through them are always affiliate links, whatever the shop. */
const NETWORKS =
  /(^|\.)(awin1\.com|shareasale\.com|linksynergy\.com|sjv\.io|pxf\.io|ojrq\.net|anrdoezrs\.net|jdoqocy\.com|tkqlhce\.com|kqzyfj\.com|dpbolvw\.net|skimresources\.com|go\.skimlinks\.com|avantlink\.com|partnerize\.com|prf\.hn|rakuten\.com|click\.linksynergy\.com|howl\.me|geni\.us)$/;

function parse(url: string): URL | null {
  try {
    const u = new URL(url.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u : null;
  } catch {
    return null;
  }
}

/** The shop behind a link, and whether it carries an affiliate ID. Null for other sites. */
export function storeOf(url: string): StoreInfo | null {
  const u = parse(url);
  if (!u) return null;
  const host = u.hostname.toLowerCase().replace(/^www\./, '');
  const rule = STORES.find((s) => s.hosts.test(host) || s.shortHosts?.test(host));
  if (rule) {
    let tagged: boolean | null = null;
    if (rule.shortHosts?.test(host)) tagged = true;
    else if (rule.tagParams) tagged = rule.tagParams.some((p) => !!u.searchParams.get(p));
    return {
      id: rule.id,
      name: rule.name,
      tagged,
      ...(tagged === false && rule.tagHelp ? { tagHelp: rule.tagHelp } : {}),
    };
  }
  if (NETWORKS.test(host)) return { id: 'network', name: 'Affiliate link', tagged: true };
  return null;
}

/** Links that should carry rel="sponsored" and count towards the affiliate disclosure. */
export function isAffiliateLink(url: string): boolean {
  return storeOf(url) !== null;
}
