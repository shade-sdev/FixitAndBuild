import type { IconName } from '../../shared/components/icon/icons';
import type { ImageRef } from './content';

// Site settings (Settings page) and the ad types shared by the site, the backoffice and the API.
// Imported by api/ too, so nothing here may touch Angular or the browser.

// ── Ads ──────────────────────────────────────────────────────────────────────

export type AdFormat = 'leaderboard' | 'rectangle' | 'halfpage' | 'in-article' | 'in-feed';

export const AD_FORMATS: readonly AdFormat[] = ['leaderboard', 'rectangle', 'halfpage', 'in-article', 'in-feed'];

/** Where each placement appears and its size: the placement map in the Ads manager. */
export const AD_PLACEMENTS: Record<AdFormat, { label: string; size: string; where: string }> = {
  leaderboard: { label: 'Leaderboard', size: '728 × 90 (320 × 100 on phones)', where: 'Top of the home page, end of each article' },
  rectangle: { label: 'Sidebar rectangle', size: '300 × 250', where: 'Top of the sidebar' },
  halfpage: { label: 'Sidebar half page', size: '300 × 600', where: 'Bottom of the sidebar (sticky on wide screens)' },
  'in-article': { label: 'In-article', size: 'Full width × 120', where: 'Between paragraphs of articles (up to 2, set per post)' },
  'in-feed': { label: 'In-feed', size: 'Full width × 120', where: 'Between posts on the home, category and tag lists' },
};

export interface AdCreative {
  headline: string;
  body: string;
  cta: string;
  url: string;
  image: ImageRef | null;
}

/** A live direct campaign, as the public site receives it. */
export interface LiveCampaign {
  id: string;
  advertiser: string;
  placements: AdFormat[];
  /** Category slugs it targets; empty = every page. */
  categories: string[];
  /** Times one reader sees it per day; 0 = no cap. */
  freqCap: number;
  weight: number;
  creative: AdCreative;
}

// ── Settings ─────────────────────────────────────────────────────────────────

export type SocialNetwork = 'facebook' | 'x' | 'instagram' | 'pinterest' | 'youtube' | 'linkedin' | 'tiktok';

export const SOCIAL_NETWORKS: Record<SocialNetwork, { label: string; icon: IconName }> = {
  facebook: { label: 'Facebook', icon: 'facebook' },
  x: { label: 'X', icon: 'x-brand' },
  instagram: { label: 'Instagram', icon: 'instagram' },
  pinterest: { label: 'Pinterest', icon: 'pinterest' },
  youtube: { label: 'YouTube', icon: 'youtube' },
  linkedin: { label: 'LinkedIn', icon: 'linkedin' },
  tiktok: { label: 'TikTok', icon: 'tiktok' },
};

export interface SocialLink {
  network: SocialNetwork;
  url: string;
}

export interface SiteSettings {
  name: string;
  tagline: string;
  /** Default meta description (home page, and pages without their own). */
  description: string;
  /** Logo URL (header falls back to the built-in mark; used in structured data). */
  logo: string;
  /** Share image for pages without their own, 1200 × 630. */
  defaultShareImage: string;
  newsletterName: string;
  social: SocialLink[];
  adsense: {
    /** Publisher id, "ca-pub-1234567890123456". Empty = AdSense off. */
    client: string;
    /** Ad unit (slot) id per placement; a placement without one never shows AdSense. */
    slots: Partial<Record<AdFormat, string>>;
  };
  /** Extra ads.txt lines (other ad networks). The AdSense line is added for you. */
  adsTxt: string;
  /** Extra robots.txt rules, added before the sitemap line. */
  robots: string;
  /** Ask AI training crawlers (GPTBot, Google-Extended, CCBot…) not to use the site. */
  blockAiCrawlers: boolean;
  /** Numeric Facebook Page id the share queue posts to. */
  facebookPageId: string;
}

export const DEFAULT_SETTINGS: SiteSettings = {
  name: 'Fix It & Build',
  tagline: 'Practical repairs, honest tool reviews, and thoughtful weekend builds for curious makers.',
  description: 'Practical repairs, honest tool reviews and thoughtful weekend builds for curious makers.',
  logo: '/favicon.svg',
  defaultShareImage: '/og-default.png',
  newsletterName: 'Workshop Dispatch',
  social: [
    { network: 'facebook', url: 'https://facebook.com' },
    { network: 'x', url: 'https://x.com' },
    { network: 'instagram', url: 'https://instagram.com' },
    { network: 'pinterest', url: 'https://pinterest.com' },
    { network: 'youtube', url: 'https://youtube.com' },
    { network: 'linkedin', url: 'https://linkedin.com' },
  ],
  adsense: { client: '', slots: {} },
  adsTxt: '',
  robots: '',
  blockAiCrawlers: false,
  facebookPageId: '',
};

/** Admin view of the settings: secrets are never sent, only whether they are set. */
export interface AdminSettings {
  settings: SiteSettings;
  facebookConnected: boolean;
  updatedAt: string | null;
}

export interface SettingsInput {
  settings: SiteSettings;
  /** New Page token; null removes it; omitted keeps the current one. */
  facebookToken?: string | null;
}

// ── Validation (shared by the API and the Settings form) ─────────────────────

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number, fallback = '') => (typeof v === 'string' ? v.trim().slice(0, max) : fallback);

/** Site path ("/x.png") or https URL; anything else is dropped. */
export function safeAssetUrl(v: unknown, fallback: string): string {
  const s = text(v, 2000);
  if (/^\/(?!\/)[^\s]*$/.test(s) || /^https:\/\/[^\s]+$/i.test(s)) return s;
  return fallback;
}

export const ADSENSE_CLIENT = /^ca-pub-\d{10,20}$/;

/** Cleans settings from the form or the database; unknown keys and bad values fall back to defaults. */
export function normalizeSettings(input: unknown): SiteSettings {
  const d = DEFAULT_SETTINGS;
  const v = isObj(input) ? input : {};
  const adsense = isObj(v['adsense']) ? v['adsense'] : {};
  const slotsIn = isObj(adsense['slots']) ? adsense['slots'] : {};
  const slots: Partial<Record<AdFormat, string>> = {};
  for (const f of AD_FORMATS) {
    const s = text(slotsIn[f], 20);
    if (/^\d{6,20}$/.test(s)) slots[f] = s;
  }
  const client = text(adsense['client'], 40);
  const social = Array.isArray(v['social'])
    ? v['social']
        .filter(isObj)
        .map((s) => ({ network: s['network'] as SocialNetwork, url: text(s['url'], 300) }))
        .filter((s) => s.network in SOCIAL_NETWORKS && /^https:\/\/[^\s]+$/i.test(s.url))
        .slice(0, 12)
    : d.social;
  return {
    name: text(v['name'], 80) || d.name,
    tagline: text(v['tagline'], 200) || d.tagline,
    description: text(v['description'], 300) || d.description,
    logo: safeAssetUrl(v['logo'], d.logo),
    defaultShareImage: safeAssetUrl(v['defaultShareImage'], d.defaultShareImage),
    newsletterName: text(v['newsletterName'], 60) || d.newsletterName,
    social,
    adsense: { client: ADSENSE_CLIENT.test(client) ? client : '', slots },
    adsTxt: text(v['adsTxt'], 10_000),
    robots: text(v['robots'], 5_000),
    blockAiCrawlers: v['blockAiCrawlers'] === true,
    facebookPageId: /^\d{5,30}$/.test(text(v['facebookPageId'], 30)) ? text(v['facebookPageId'], 30) : '',
  };
}
