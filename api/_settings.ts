// Site settings: one row in site_settings. Public fields in `data`, integration tokens in `secrets`
// (never sent to a browser). Read often (every page render), so cached for a minute per instance.
import {
  type AdminSettings,
  DEFAULT_SETTINGS,
  normalizeSettings,
  type SiteSettings,
} from '../src/app/core/models/settings.js';
import { HttpError } from './_http.js';
import { db, isMissingSchema } from './_supabase.js';

interface Secrets {
  facebookToken?: string;
}

let cache: { at: number; settings: SiteSettings } | null = null;
const TTL = 60_000;

/** Public settings. Defaults until migration 003 has run, so the site keeps working. */
export async function getSettings(): Promise<SiteSettings> {
  if (cache && Date.now() - cache.at < TTL) return cache.settings;
  try {
    const { data, error } = await db().from('site_settings').select('data').eq('id', 1).maybeSingle();
    if (error) throw error;
    const settings = normalizeSettings({ ...DEFAULT_SETTINGS, ...((data?.['data'] as object | undefined) ?? {}) });
    cache = { at: Date.now(), settings };
    return settings;
  } catch (err) {
    if (!isMissingSchema(err)) console.error('✗ settings', err);
    return DEFAULT_SETTINGS;
  }
}

export async function getSecrets(): Promise<Secrets> {
  const { data, error } = await db().from('site_settings').select('secrets').eq('id', 1).maybeSingle();
  if (error) throw error;
  return (data?.['secrets'] as Secrets | undefined) ?? {};
}

export async function getAdminSettings(): Promise<AdminSettings> {
  const { data, error } = await db().from('site_settings').select('data, secrets, updated_at').eq('id', 1).maybeSingle();
  if (error) throw error;
  const secrets = (data?.['secrets'] as Secrets | undefined) ?? {};
  return {
    settings: normalizeSettings({ ...DEFAULT_SETTINGS, ...((data?.['data'] as object | undefined) ?? {}) }),
    facebookConnected: !!secrets.facebookToken,
    updatedAt: (data?.['updated_at'] as string | undefined) ?? null,
  };
}

export async function saveSettings(body: unknown): Promise<AdminSettings> {
  const input = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  // robots.txt rules are edited in the SEO center (saveRobots): keep the stored ones.
  const current = (await getAdminSettings()).settings;
  const settings = normalizeSettings({ ...(input['settings'] as object), robots: current.robots, blockAiCrawlers: current.blockAiCrawlers });
  const row: Record<string, unknown> = { id: 1, data: settings };

  if ('facebookToken' in input) {
    const token = input['facebookToken'];
    if (token !== null && (typeof token !== 'string' || !/^[A-Za-z0-9_|-]{20,600}$/.test(token.trim())))
      throw new HttpError(400, 'That doesn’t look like a Facebook Page access token.');
    const secrets = await getSecrets();
    row['secrets'] = token === null ? { ...secrets, facebookToken: undefined } : { ...secrets, facebookToken: (token as string).trim() };
  }

  const { error } = await db().from('site_settings').upsert(row);
  if (error) throw error;
  cache = null;
  return getAdminSettings();
}

/** robots.txt rules only: the SEO center (editors may use it; full Settings are admin-only). */
export async function getRobots(): Promise<{ robots: string; blockAiCrawlers: boolean }> {
  const { settings } = await getAdminSettings();
  return { robots: settings.robots, blockAiCrawlers: settings.blockAiCrawlers };
}

export async function saveRobots(body: unknown): Promise<{ robots: string; blockAiCrawlers: boolean }> {
  const input = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
  const { settings } = await getAdminSettings();
  const next = normalizeSettings({ ...settings, robots: input['robots'], blockAiCrawlers: input['blockAiCrawlers'] === true });
  const { error } = await db().from('site_settings').update({ data: next }).eq('id', 1);
  if (error) throw error;
  cache = null;
  return { robots: next.robots, blockAiCrawlers: next.blockAiCrawlers };
}
