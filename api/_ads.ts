// Ads: advertisers, direct campaigns, their reports, what the public site may show, impression and
// click counting, and ads.txt.
import type {
  AdCampaign,
  AdReport,
  Advertiser,
  CampaignState,
} from '../src/app/core/models/admin.js';
import { validateImage } from '../src/app/core/content/post-rules.js';
import {
  AD_FORMATS,
  type AdCreative,
  type AdFormat,
  type LiveCampaign,
  type SiteSettings,
} from '../src/app/core/models/settings.js';
import { HttpError } from './_http.js';
import { db, isMissingSchema } from './_supabase.js';

type Row = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

const isObj = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const today = () => new Date().toISOString().slice(0, 10);

function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data;
}

export function campaignState(status: string, startsOn: string, endsOn: string | null, day = today()): CampaignState {
  if (endsOn && endsOn < day) return 'ended';
  if (status === 'paused') return 'paused';
  return startsOn > day ? 'scheduled' : 'running';
}

// ── Validation ───────────────────────────────────────────────────────────────

function httpsUrl(v: unknown, field: string): string {
  const s = text(v, 2000);
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' && !u.username && !u.password) return u.href;
  } catch {
    // fall through
  }
  throw new HttpError(400, `${field} must be a full https:// link.`);
}

function creativeOf(v: unknown): AdCreative {
  const c = isObj(v) ? v : {};
  const headline = text(c['headline'], 70);
  const cta = text(c['cta'], 30);
  if (!headline) throw new HttpError(400, 'Write a headline for the ad.');
  if (!cta) throw new HttpError(400, 'Write the button text for the ad.');
  const image = c['image'] ? validateImage(c['image']) : null;
  if (image && !image.alt.trim()) throw new HttpError(400, 'Describe the ad image (alt text).');
  return { headline, body: text(c['body'], 160), cta, url: httpsUrl(c['url'], 'The ad link'), image };
}

function advertiserRow(v: unknown): Row {
  const b = isObj(v) ? v : {};
  const name = text(b['name'], 120);
  if (!name) throw new HttpError(400, 'Enter the advertiser’s name.');
  const email = text(b['contactEmail'], 254);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'Enter a valid contact email.');
  const website = text(b['website'], 300);
  return {
    name,
    contact_name: text(b['contactName'], 120),
    contact_email: email,
    website: website ? httpsUrl(website, 'The website') : '',
    notes: text(b['notes'], 2000),
  };
}

function campaignRow(v: unknown): Row {
  const b = isObj(v) ? v : {};
  const advertiserId = text(b['advertiserId'], 40);
  if (!UUID.test(advertiserId)) throw new HttpError(400, 'Choose an advertiser.');
  const name = text(b['name'], 120);
  if (!name) throw new HttpError(400, 'Name the campaign.');
  const startsOn = text(b['startsOn'], 10);
  const endsOn = text(b['endsOn'], 10) || null;
  if (!DATE.test(startsOn)) throw new HttpError(400, 'Choose a start date.');
  if (endsOn && (!DATE.test(endsOn) || endsOn < startsOn)) throw new HttpError(400, 'The end date must be on or after the start date.');
  const placements = Array.isArray(b['placements'])
    ? [...new Set(b['placements'].filter((p): p is AdFormat => AD_FORMATS.includes(p as AdFormat)))]
    : [];
  if (!placements.length) throw new HttpError(400, 'Choose at least one placement.');
  const categories = Array.isArray(b['categories'])
    ? [...new Set(b['categories'].filter((c): c is string => typeof c === 'string' && SLUG.test(c)))].slice(0, 50)
    : [];
  const int = (x: unknown, min: number, max: number, d: number) =>
    Number.isInteger(x) ? Math.min(max, Math.max(min, x as number)) : d;
  return {
    advertiser_id: advertiserId,
    name,
    status: b['status'] === 'paused' ? 'paused' : 'active',
    starts_on: startsOn,
    ends_on: endsOn,
    placements,
    categories,
    freq_cap: int(b['freqCap'], 0, 100, 0),
    weight: int(b['weight'], 1, 100, 1),
    creative: creativeOf(b['creative']),
  };
}

// ── Admin: advertisers ───────────────────────────────────────────────────────

export async function listAdvertisers(): Promise<Advertiser[]> {
  const [ads, camps] = await Promise.all([
    db().from('advertisers').select('*').order('name').then(check),
    db().from('ad_campaigns').select('advertiser_id, status, starts_on, ends_on').then(check),
  ]);
  return (ads as Row[]).map((a) => {
    const own = (camps as Row[]).filter((c) => c['advertiser_id'] === a['id']);
    return {
      id: a['id'] as string,
      name: a['name'] as string,
      contactName: a['contact_name'] as string,
      contactEmail: a['contact_email'] as string,
      website: a['website'] as string,
      notes: a['notes'] as string,
      campaigns: own.length,
      running: own.filter(
        (c) => campaignState(c['status'] as string, c['starts_on'] as string, c['ends_on'] as string | null) === 'running',
      ).length,
      createdAt: a['created_at'] as string,
    };
  });
}

export async function saveAdvertiser(id: string | null, body: unknown): Promise<Advertiser[]> {
  const row = advertiserRow(body);
  if (id) {
    if (!UUID.test(id)) throw new HttpError(404, 'Not found');
    check(await db().from('advertisers').update(row).eq('id', id));
  } else {
    check(await db().from('advertisers').insert(row));
  }
  return listAdvertisers();
}

export async function deleteAdvertiser(id: string): Promise<Advertiser[]> {
  if (!UUID.test(id)) throw new HttpError(404, 'Not found');
  check(await db().from('advertisers').delete().eq('id', id));
  return listAdvertisers();
}

// ── Admin: campaigns ─────────────────────────────────────────────────────────

export async function listCampaigns(): Promise<AdCampaign[]> {
  const since = new Date(Date.now() - 29 * 86_400_000).toISOString().slice(0, 10);
  const [rows, stats] = await Promise.all([
    db().from('ad_campaigns').select('*, advertisers(name)').order('starts_on', { ascending: false }).then(check),
    db().from('ad_stats_daily').select('campaign_id, impressions, clicks').gte('day', since).then(check),
  ]);
  return (rows as Row[]).map((r) => {
    const own = (stats as Row[]).filter((s) => s['campaign_id'] === r['id']);
    return {
      id: r['id'] as string,
      advertiserId: r['advertiser_id'] as string,
      advertiser: ((r['advertisers'] as Row | null)?.['name'] as string | undefined) ?? '',
      name: r['name'] as string,
      status: r['status'] as 'active' | 'paused',
      state: campaignState(r['status'] as string, r['starts_on'] as string, r['ends_on'] as string | null),
      startsOn: r['starts_on'] as string,
      endsOn: (r['ends_on'] as string | null) ?? null,
      placements: r['placements'] as AdFormat[],
      categories: r['categories'] as string[],
      freqCap: r['freq_cap'] as number,
      weight: r['weight'] as number,
      creative: r['creative'] as AdCreative,
      impressions: own.reduce((n, s) => n + (s['impressions'] as number), 0),
      clicks: own.reduce((n, s) => n + (s['clicks'] as number), 0),
    };
  });
}

export async function saveCampaign(id: string | null, body: unknown): Promise<AdCampaign[]> {
  const row = campaignRow(body);
  if (id) {
    if (!UUID.test(id)) throw new HttpError(404, 'Not found');
    check(await db().from('ad_campaigns').update(row).eq('id', id));
  } else {
    check(await db().from('ad_campaigns').insert(row));
  }
  live = null;
  return listCampaigns();
}

export async function deleteCampaign(id: string): Promise<AdCampaign[]> {
  if (!UUID.test(id)) throw new HttpError(404, 'Not found');
  check(await db().from('ad_campaigns').delete().eq('id', id));
  live = null;
  return listCampaigns();
}

// ── Admin: report ────────────────────────────────────────────────────────────

export async function adReport(query: Record<string, unknown>): Promise<AdReport> {
  const days = [7, 30, 90].includes(Number(query['days'])) ? Number(query['days']) : 30;
  const advertiser = typeof query['advertiser'] === 'string' && UUID.test(query['advertiser']) ? query['advertiser'] : null;
  const to = today();
  const from = new Date(Date.now() - (days - 1) * 86_400_000).toISOString().slice(0, 10);

  let camps = db().from('ad_campaigns').select('id, name, advertisers(name)');
  if (advertiser) camps = camps.eq('advertiser_id', advertiser);
  const campaigns = check(await camps) as Row[];
  const ids = campaigns.map((c) => c['id'] as string);
  const stats = ids.length
    ? (check(
        await db().from('ad_stats_daily').select('campaign_id, day, placement, impressions, clicks').gte('day', from).in('campaign_id', ids),
      ) as Row[])
    : [];

  const byDay = new Map<string, { impressions: number; clicks: number }>();
  for (let t = Date.parse(from); t <= Date.parse(to); t += 86_400_000) {
    byDay.set(new Date(t).toISOString().slice(0, 10), { impressions: 0, clicks: 0 });
  }
  const byCampaign = new Map<string, { impressions: number; clicks: number }>();
  const byPlacement = new Map<string, { impressions: number; clicks: number }>();
  const add = (m: Map<string, { impressions: number; clicks: number }>, k: string, s: Row) => {
    const e = m.get(k) ?? { impressions: 0, clicks: 0 };
    e.impressions += s['impressions'] as number;
    e.clicks += s['clicks'] as number;
    m.set(k, e);
  };
  for (const s of stats) {
    add(byDay, s['day'] as string, s);
    add(byCampaign, s['campaign_id'] as string, s);
    add(byPlacement, s['placement'] as string, s);
  }
  const totals = [...byCampaign.values()].reduce(
    (t, e) => ({ impressions: t.impressions + e.impressions, clicks: t.clicks + e.clicks }),
    { impressions: 0, clicks: 0 },
  );
  return {
    days,
    from,
    to,
    totals,
    byDay: [...byDay].map(([day, e]) => ({ day, ...e })),
    byCampaign: campaigns
      .map((c) => ({
        id: c['id'] as string,
        name: c['name'] as string,
        advertiser: ((c['advertisers'] as Row | null)?.['name'] as string | undefined) ?? '',
        ...(byCampaign.get(c['id'] as string) ?? { impressions: 0, clicks: 0 }),
      }))
      .sort((a, b) => b.impressions - a.impressions),
    byPlacement: AD_FORMATS.map((p) => ({ placement: p, ...(byPlacement.get(p) ?? { impressions: 0, clicks: 0 }) })),
  };
}

// ── Public ───────────────────────────────────────────────────────────────────

let live: { at: number; day: string; campaigns: LiveCampaign[] } | null = null;

/** Campaigns running today. Cached for a minute; an empty list until migration 003 has run. */
export async function liveCampaigns(): Promise<LiveCampaign[]> {
  const day = today();
  if (live && live.day === day && Date.now() - live.at < 60_000) return live.campaigns;
  try {
    const rows = check(
      await db()
        .from('ad_campaigns')
        .select('id, placements, categories, freq_cap, weight, creative, advertisers(name)')
        .eq('status', 'active')
        .lte('starts_on', day)
        .or(`ends_on.is.null,ends_on.gte.${day}`),
    ) as Row[];
    const campaigns = rows.map((r) => ({
      id: r['id'] as string,
      advertiser: ((r['advertisers'] as Row | null)?.['name'] as string | undefined) ?? '',
      placements: r['placements'] as AdFormat[],
      categories: r['categories'] as string[],
      freqCap: r['freq_cap'] as number,
      weight: r['weight'] as number,
      creative: r['creative'] as AdCreative,
    }));
    live = { at: Date.now(), day, campaigns };
    return campaigns;
  } catch (err) {
    if (!isMissingSchema(err)) console.error('✗ live campaigns', err);
    return [];
  }
}

/** Impression (ad 50% on screen) or click, sent by the reader's browser. */
export async function recordAdEvent(raw: unknown): Promise<void> {
  const b = isObj(raw) ? raw : {};
  const campaign = text(b['c'], 40);
  const placement = text(b['p'], 20) as AdFormat;
  if (!UUID.test(campaign) || !AD_FORMATS.includes(placement) || (b['k'] !== 'view' && b['k'] !== 'click')) {
    throw new HttpError(400, 'Bad ad event.');
  }
  const { error } = await db().rpc('record_ad_event', { p_campaign: campaign, p_placement: placement, p_click: b['k'] === 'click' });
  if (error) throw error;
}

/** ads.txt: the AdSense line when a publisher id is set, then any extra lines from Settings. */
export function adsTxt(settings: SiteSettings): string {
  const lines: string[] = [];
  if (settings.adsense.client) {
    lines.push(`google.com, ${settings.adsense.client.replace(/^ca-/, '')}, DIRECT, f08c47fec0942fa0`);
  }
  for (const line of settings.adsTxt.split(/\r?\n/)) {
    const l = line.trim();
    if (l && !lines.includes(l)) lines.push(l);
  }
  return lines.length ? lines.join('\n') + '\n' : '';
}
