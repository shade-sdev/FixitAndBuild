// Social share queue. Facebook and Instagram items are posted by the server when they're due (Graph
// API, Page token from Settings; Instagram through the professional account linked to that Page).
// X, Pinterest and LinkedIn have no posting here: when due, the queue opens their share page for you
// and you mark the item as shared.
import {
  AUTO_NETWORKS,
  SHARE_NETWORKS,
  isJpegUrl,
  type SocialStatus,
  type ShareItem,
  type ShareNetwork,
  type ShareStatus,
} from '../src/app/core/models/admin.js';
import type { Caller } from './_auth.js';
import { HttpError } from './_http.js';
import { getSecrets, getSettings } from './_settings.js';
import { db, isMissingSchema } from './_supabase.js';

type Row = Record<string, unknown>;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const GRAPH = 'https://graph.facebook.com/v23.0';
const COLS = 'id, network, message, image_url, scheduled_at, status, sent_at, external_url, error, post:posts(id, title, slug), creator:staff_users(name)';

const isObj = (v: unknown): v is Row => typeof v === 'object' && v !== null && !Array.isArray(v);

function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data;
}

function toItem(r: Row): ShareItem {
  const post = (r['post'] as Row | null) ?? {};
  return {
    id: r['id'] as string,
    post: { id: post['id'] as string, title: post['title'] as string, slug: post['slug'] as string },
    network: r['network'] as ShareNetwork,
    message: r['message'] as string,
    imageUrl: (r['image_url'] as string | null) ?? null,
    scheduledAt: r['scheduled_at'] as string,
    status: r['status'] as ShareStatus,
    sentAt: (r['sent_at'] as string | null) ?? null,
    externalUrl: (r['external_url'] as string | null) ?? null,
    error: (r['error'] as string | null) ?? null,
    createdBy: ((r['creator'] as Row | null)?.['name'] as string | undefined) ?? null,
  };
}

export async function listShares(): Promise<ShareItem[]> {
  const rows = check(await db().from('social_posts').select(COLS).order('scheduled_at', { ascending: false }).limit(300)) as Row[];
  return rows.map(toItem);
}

function imageUrl(v: unknown): string | null {
  return typeof v === 'string' && /^https:\/\/[^\s]{1,2000}$/i.test(v.trim()) ? v.trim() : null;
}

function when(v: unknown): string {
  if (typeof v !== 'string' || Number.isNaN(Date.parse(v))) return new Date().toISOString();
  const t = Date.parse(v);
  if (t > Date.now() + 366 * 86_400_000) throw new HttpError(400, 'Schedule it within the next year.');
  return new Date(Math.max(t, Date.now())).toISOString();
}

export async function addShares(caller: Caller, body: unknown): Promise<ShareItem[]> {
  const b = isObj(body) ? body : {};
  const postId = typeof b['postId'] === 'string' ? b['postId'] : '';
  if (!UUID.test(postId)) throw new HttpError(400, 'Choose a post.');
  const networks = Array.isArray(b['networks'])
    ? [...new Set(b['networks'].filter((n): n is ShareNetwork => SHARE_NETWORKS.includes(n as ShareNetwork)))]
    : [];
  if (!networks.length) throw new HttpError(400, 'Choose at least one network.');
  const message = typeof b['message'] === 'string' ? b['message'].trim().slice(0, 5000) : '';
  if (!message) throw new HttpError(400, 'Write the message to post.');
  if (networks.includes('instagram') && !isJpegUrl(imageUrl(b['imageUrl']))) {
    throw new HttpError(400, 'Instagram needs a JPEG image: use the square share image.');
  }
  if (networks.includes('instagram') && message.length > 2200) {
    throw new HttpError(400, 'Instagram captions can be at most 2,200 characters.');
  }

  const post = check(await db().from('posts').select('id, status, published_at').eq('id', postId).maybeSingle()) as Row | null;
  if (!post || post['status'] !== 'published') throw new HttpError(422, 'Only published or scheduled posts can be shared.');
  // A scheduled post can't be shared before it goes live.
  const scheduledAt = new Date(Math.max(Date.parse(when(b['scheduledAt'])), Date.parse(post['published_at'] as string))).toISOString();

  check(
    await db()
      .from('social_posts')
      .insert(
        networks.map((network) => ({
          post_id: postId,
          network,
          message,
          image_url: imageUrl(b['imageUrl']),
          scheduled_at: scheduledAt,
          created_by: caller.id,
        })),
      ),
  );
  return listShares();
}

/** Edit a queued item, mark one shared by hand, or put a failed one back in the queue. */
export async function updateShare(id: string, body: unknown): Promise<ShareItem[]> {
  if (!UUID.test(id)) throw new HttpError(404, 'Not found');
  const b = isObj(body) ? body : {};
  const item = check(await db().from('social_posts').select('status, network').eq('id', id).maybeSingle()) as Row | null;
  if (!item) throw new HttpError(404, 'Not found');

  let patch: Row;
  if (b['action'] === 'mark-sent') {
    const url = typeof b['externalUrl'] === 'string' && /^https:\/\/\S+$/.test(b['externalUrl']) ? b['externalUrl'] : null;
    patch = { status: 'sent', sent_at: new Date().toISOString(), external_url: url, error: null };
  } else if (b['action'] === 'retry') {
    if (item['status'] !== 'failed') throw new HttpError(409, 'Only failed items can be retried.');
    patch = { status: 'queued', scheduled_at: new Date().toISOString(), error: null };
  } else {
    if (item['status'] !== 'queued' && item['status'] !== 'failed') throw new HttpError(409, 'This item has already been shared.');
    const message = typeof b['message'] === 'string' ? b['message'].trim().slice(0, 5000) : '';
    if (!message) throw new HttpError(400, 'Write the message to post.');
    if (item['network'] === 'instagram' && !isJpegUrl(imageUrl(b['imageUrl']))) {
      throw new HttpError(400, 'Instagram needs a JPEG image: use the square share image.');
    }
    patch = { message, image_url: imageUrl(b['imageUrl']), scheduled_at: when(b['scheduledAt']), status: 'queued', error: null };
  }
  check(await db().from('social_posts').update(patch).eq('id', id));
  return listShares();
}

export async function deleteShare(id: string): Promise<ShareItem[]> {
  if (!UUID.test(id)) throw new HttpError(404, 'Not found');
  check(await db().from('social_posts').delete().eq('id', id).neq('status', 'sending'));
  return listShares();
}

// ── Facebook and Instagram posting ───────────────────────────────────────────

type GraphAnswer = { id?: string; status_code?: string; permalink?: string; error?: { message?: string } };

async function graph(path: string, token: string, form?: Record<string, string>): Promise<GraphAnswer> {
  const init: RequestInit = { signal: AbortSignal.timeout(15_000) };
  let url = `${GRAPH}/${path}`;
  if (form) {
    init.method = 'POST';
    init.body = new URLSearchParams({ ...form, access_token: token });
  } else {
    url += `${url.includes('?') ? '&' : '?'}access_token=${encodeURIComponent(token)}`;
  }
  const res = await fetch(url, init);
  const json = (await res.json().catch(() => ({}))) as GraphAnswer;
  if (!res.ok || json.error) throw new Error(json.error?.message?.slice(0, 300) ?? `Meta answered ${res.status}.`);
  return json;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Instagram: a media container is made from the image URL (Meta fetches it), then published once
 * it's ready. Captions can't carry clickable links, so the message goes as it is.
 */
async function postToInstagram(item: Row, igId: string, token: string): Promise<string> {
  const image = (item['image_url'] as string | null) ?? null;
  if (!isJpegUrl(image)) throw new Error('Instagram needs a JPEG image: use the square share image.');
  const container = await graph(`${igId}/media`, token, { image_url: image!, caption: item['message'] as string });
  if (!container.id) throw new Error('Instagram didn’t accept the image.');
  for (let i = 0; i < 5; i++) {
    const s = await graph(`${container.id}?fields=status_code`, token);
    if (s.status_code === 'FINISHED') break;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') {
      throw new Error('Instagram couldn’t use the image (it must be a JPEG between 4:5 and 1.91:1).');
    }
    await sleep(1500);
  }
  const published = await graph(`${igId}/media_publish`, token, { creation_id: container.id });
  if (!published.id) throw new Error('Instagram didn’t publish the post.');
  const media = await graph(`${published.id}?fields=permalink`, token).catch(() => ({}) as GraphAnswer);
  return media.permalink ?? 'https://www.instagram.com/';
}

let igCache: { key: string; at: number; value: { id: string | null; username: string | null; problem: string | null } } | null = null;

/** The Instagram professional account linked to the Page (asked once every 10 minutes per server). */
async function instagramAccount(pageId: string, token: string): Promise<{ id: string | null; username: string | null; problem: string | null }> {
  const key = `${pageId}:${token.slice(-12)}`;
  if (igCache && igCache.key === key && Date.now() - igCache.at < 10 * 60_000) return igCache.value;
  let value: { id: string | null; username: string | null; problem: string | null };
  try {
    const res = (await graph(`${pageId}?fields=instagram_business_account{id,username}`, token)) as GraphAnswer & {
      instagram_business_account?: { id?: string; username?: string };
    };
    const ig = res.instagram_business_account;
    value = ig?.id
      ? { id: ig.id, username: ig.username ?? null, problem: null }
      : { id: null, username: null, problem: 'No Instagram professional account is linked to this Facebook Page.' };
  } catch (err) {
    value = { id: null, username: null, problem: err instanceof Error ? err.message : 'Meta couldn’t be reached.' };
  }
  igCache = { key, at: Date.now(), value };
  return value;
}

async function postToFacebook(item: Row, origin: string, pageId: string, token: string): Promise<string> {
  const post = (item['post'] as Row | null) ?? {};
  const form = new URLSearchParams({
    message: item['message'] as string,
    link: `${origin}/posts/${post['slug'] as string}`,
    access_token: token,
  });
  const res = await fetch(`${GRAPH}/${pageId}/feed`, { method: 'POST', body: form, signal: AbortSignal.timeout(15_000) });
  const json = (await res.json().catch(() => ({}))) as { id?: string; error?: { message?: string } };
  if (!res.ok || !json.id) {
    throw new Error(json.error?.message?.slice(0, 300) ?? `Facebook answered ${res.status}.`);
  }
  return `https://www.facebook.com/${json.id}`;
}

/**
 * Claims due Facebook and Instagram items (queued → sending in one update, so two servers can't both post one)
 * and posts them. `only` restricts it to one item ("Post now"). Returns how many went out.
 */
export async function runDueShares(origin: string, only?: string): Promise<{ sent: number; failed: number }> {
  // Only networks the site can post to right now; the rest stay queued for sharing by hand.
  const [settings, secrets] = await Promise.all([getSettings(), getSecrets()]);
  const pageId = settings.facebookPageId;
  const token = secrets.facebookToken;
  if (!pageId || !token) return { sent: 0, failed: 0 };
  const ig = await instagramAccount(pageId, token);
  const networks = AUTO_NETWORKS.filter((n) => n === 'facebook' || !!ig.id) as ShareNetwork[];

  let claim = db()
    .from('social_posts')
    .update({ status: 'sending' })
    .eq('status', 'queued')
    .in('network', networks)
    .lte('scheduled_at', new Date().toISOString());
  if (only) claim = claim.eq('id', only);
  const claimed = check(await claim.select('id, network, message, image_url, post:posts(slug)')) as Row[];
  if (!claimed.length) return { sent: 0, failed: 0 };

  let sent = 0;
  let failed = 0;
  for (const item of claimed) {
    try {
      const url =
        item['network'] === 'instagram'
          ? await postToInstagram(item, ig.id!, token)
          : await postToFacebook(item, origin, pageId, token);
      await db().from('social_posts').update({ status: 'sent', sent_at: new Date().toISOString(), external_url: url, error: null }).eq('id', item['id'] as string);
      sent++;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Posting failed.';
      await db().from('social_posts').update({ status: 'failed', error: message }).eq('id', item['id'] as string);
      failed++;
    }
  }
  return { sent, failed };
}

/** "Post now" on one Facebook or Instagram item. */
export async function sendShareNow(id: string, origin: string): Promise<ShareItem[]> {
  if (!UUID.test(id)) throw new HttpError(404, 'Not found');
  const item = check(await db().from('social_posts').select('network, status').eq('id', id).maybeSingle()) as Row | null;
  if (!item) throw new HttpError(404, 'Not found');
  if (!AUTO_NETWORKS.includes(item['network'] as ShareNetwork)) {
    throw new HttpError(400, 'Only Facebook and Instagram items are posted by the site.');
  }
  if (item['status'] !== 'queued') throw new HttpError(409, 'This item isn’t waiting in the queue.');
  const status = await socialStatus();
  if (!status.facebookConnected) throw new HttpError(409, 'Facebook isn’t connected: add the Page id and token in Settings.');
  if (item['network'] === 'instagram' && !status.instagramConnected) {
    throw new HttpError(409, `Instagram isn’t connected: ${status.instagramProblem ?? 'link a professional account to the Page.'}`);
  }
  check(await db().from('social_posts').update({ scheduled_at: new Date().toISOString() }).eq('id', id));
  await runDueShares(origin, id);
  return listShares();
}

let lastRun = 0;

/**
 * Cheap background check, called from reader traffic (page views): at most every 5 minutes per
 * server, posts any due Facebook and Instagram items. Vercel's Hobby plan only allows a daily cron job, so this
 * keeps scheduled posts close to their time.
 */
export async function maybeRunDueShares(origin: string): Promise<void> {
  if (Date.now() - lastRun < 5 * 60_000) return;
  lastRun = Date.now();
  try {
    await runDueShares(origin);
  } catch (err) {
    if (!isMissingSchema(err)) console.error('✗ social queue', err);
  }
}

/** What the server can post: Facebook (Page id and token saved in Settings) and the Page's Instagram account. */
export async function socialStatus(): Promise<SocialStatus> {
  const [settings, secrets] = await Promise.all([getSettings(), getSecrets()]);
  const facebookConnected = !!settings.facebookPageId && !!secrets.facebookToken;
  if (!facebookConnected) {
    return { facebookConnected, instagramConnected: false, instagramUsername: null, instagramProblem: null };
  }
  const ig = await instagramAccount(settings.facebookPageId, secrets.facebookToken!);
  return { facebookConnected, instagramConnected: !!ig.id, instagramUsername: ig.username, instagramProblem: ig.problem };
}
