// Media library. Files go straight from the browser to Supabase Storage through a signed upload
// URL (so 100 MB videos never pass through a serverless function), then get registered here.
import { randomUUID } from 'node:crypto';

import type { MediaDetail, MediaItem, MediaKind, MediaList, MediaSort, UploadTicket } from '../src/app/core/models/admin.js';
import { can, MEDIA_MAX_BYTES, MEDIA_MIME } from '../src/app/core/models/admin.js';
import { slugify } from '../src/app/core/content/post-layout.js';
import type { Caller } from './_auth.js';
import { isUuid } from './_admin-posts.js';
import { HttpError, str } from './_http.js';
import { db } from './_supabase.js';

const BUCKET = 'media';
const PAGE_SIZE = 24;
const PATH_PATTERN = /^uploads\/\d{4}\/\d{2}\/[a-f0-9]{8}-[a-z0-9-]{1,60}\.(jpg|png|webp|avif|gif|mp4|webm)$/;
const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
  'video/mp4': 'mp4',
  'video/webm': 'webm',
};

type Row = Record<string, unknown>;
type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const text = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '');

function check<T>(result: { data: T; error: unknown }): T {
  if (result.error) throw result.error;
  return result.data;
}

const COLS = 'id, path, url, kind, mime, size, width, height, duration, filename, alt, caption, credit, focal_x, focal_y, uploaded_by, created_at';

function toItem(r: Row, uses: number): MediaItem {
  return {
    id: r['id'] as string,
    url: r['url'] as string,
    kind: r['kind'] as MediaKind,
    mime: r['mime'] as string,
    size: Number(r['size'] ?? 0),
    width: (r['width'] as number | null) ?? null,
    height: (r['height'] as number | null) ?? null,
    duration: r['duration'] === null || r['duration'] === undefined ? null : Number(r['duration']),
    filename: r['filename'] as string,
    alt: (r['alt'] as string) ?? '',
    caption: (r['caption'] as string) ?? '',
    credit: (r['credit'] as string) ?? '',
    focal: { x: Number(r['focal_x'] ?? 50), y: Number(r['focal_y'] ?? 50) },
    uploadedBy: (r['uploaded_by'] as string | null) ?? null,
    createdAt: r['created_at'] as string,
    uses,
  };
}

async function usage(): Promise<Map<string, { posts: string[]; other: number }>> {
  const rows = check(await db().rpc('media_usage')) as Row[];
  return new Map(
    rows.map((r) => [r['media_id'] as string, { posts: (r['post_ids'] as string[]) ?? [], other: Number(r['other_uses'] ?? 0) }]),
  );
}

const SORTS: readonly MediaSort[] = ['newest', 'largest', 'used'];

export async function listMedia(query: Record<string, unknown>): Promise<MediaList> {
  const [rows, uses] = await Promise.all([db().from('media').select(COLS).order('created_at', { ascending: false }), usage()]);
  const kind = str(query['kind']);
  const q = str(query['q'], 100)?.toLowerCase();
  const unused = str(query['unused']) === '1';
  const sort = SORTS.find((s) => s === str(query['sort'])) ?? 'newest';
  const page = Math.max(1, Math.min(1000, Number(str(query['page'])) || 1));

  let items = (check(rows) as Row[]).map((r) => {
    const u = uses.get(r['id'] as string);
    return toItem(r, (u?.posts.length ?? 0) + (u?.other ?? 0));
  });
  if (kind === 'image' || kind === 'video') items = items.filter((i) => i.kind === kind);
  if (q) items = items.filter((i) => i.filename.toLowerCase().includes(q) || i.alt.toLowerCase().includes(q));
  if (unused) items = items.filter((i) => i.uses === 0);
  if (sort === 'largest') items.sort((a, b) => b.size - a.size);
  else if (sort === 'used') items.sort((a, b) => b.uses - a.uses);

  const from = (page - 1) * PAGE_SIZE;
  return {
    items: items.slice(from, from + PAGE_SIZE),
    page,
    pageCount: Math.max(1, Math.ceil(items.length / PAGE_SIZE)),
    total: items.length,
  };
}

async function loadRow(id: string): Promise<Row> {
  if (!isUuid(id)) throw new HttpError(404, 'File not found.');
  const row = check(await db().from('media').select(COLS).eq('id', id).maybeSingle()) as Row | null;
  if (!row) throw new HttpError(404, 'File not found.');
  return row;
}

export async function getMedia(id: string): Promise<MediaDetail> {
  const row = await loadRow(id);
  const u = (await usage()).get(id);
  const postIds = u?.posts ?? [];
  const posts = postIds.length
    ? (check(await db().from('posts').select('id, title, slug').in('id', postIds)) as Row[])
    : [];
  return {
    ...toItem(row, postIds.length + (u?.other ?? 0)),
    usedIn: posts.map((p) => ({ id: p['id'] as string, title: p['title'] as string, slug: p['slug'] as string })),
  };
}

/** Step 1 of an upload: a one-time URL the browser PUTs the file to. */
export async function uploadTicket(body: unknown): Promise<UploadTicket> {
  if (!isObj(body)) throw new HttpError(400, 'Invalid upload.');
  const mime = text(body['mime'], 50);
  const size = Number(body['size']);
  if (!MEDIA_MIME[mime]) throw new HttpError(422, 'Use a JPEG, PNG, WebP, AVIF or GIF image, or an MP4 or WebM video.');
  if (!Number.isFinite(size) || size <= 0) throw new HttpError(422, 'That file is empty.');
  if (size > MEDIA_MAX_BYTES) throw new HttpError(422, `Files can be up to ${MEDIA_MAX_BYTES / 1024 / 1024} MB.`);

  const base = slugify(text(body['filename'], 200).replace(/\.[^.]+$/, '')).slice(0, 60) || 'file';
  const now = new Date();
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const path = `uploads/${now.getUTCFullYear()}/${month}/${randomUUID().slice(0, 8)}-${base}.${EXT[mime]}`;
  const { data, error } = await db().storage.from(BUCKET).createSignedUploadUrl(path);
  if (error || !data) throw error ?? new Error('No upload URL');
  return { path, signedUrl: data.signedUrl };
}

/** Step 2: record the uploaded file. Size and type are read back from Storage, not trusted from the browser. */
export async function registerMedia(caller: Caller, body: unknown): Promise<MediaItem> {
  if (!isObj(body)) throw new HttpError(400, 'Invalid file.');
  const path = text(body['path'], 200);
  if (!PATH_PATTERN.test(path)) throw new HttpError(422, 'Invalid file path.');

  const bucket = db().storage.from(BUCKET);
  const { data: info, error } = await bucket.info(path);
  if (error || !info) throw new HttpError(422, 'The upload didn’t finish. Try again.');
  const mime = (info.contentType ?? '').split(';')[0]?.trim() ?? '';
  const kind = MEDIA_MIME[mime];
  if (!kind) {
    await bucket.remove([path]);
    throw new HttpError(422, 'That file type isn’t allowed.');
  }

  const dim = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 && v < 20_000 ? v : null);
  const duration = typeof body['duration'] === 'number' && body['duration'] > 0 ? Math.round(body['duration'] * 10) / 10 : null;
  const record = {
    path,
    url: bucket.getPublicUrl(path).data.publicUrl,
    kind,
    mime,
    size: Number(info.size ?? body['size'] ?? 0),
    width: dim(body['width']),
    height: dim(body['height']),
    duration: kind === 'video' ? duration : null,
    filename: text(body['filename'], 200) || path.split('/').pop()!,
    alt: text(body['alt'], 300),
    uploaded_by: caller.id,
  };
  const row = check(await db().from('media').insert(record).select(COLS).single()) as Row;
  return toItem(row, 0);
}

function assertCanManage(caller: Caller, row: Row): void {
  if (!can(caller.role, 'media.manageAny') && row['uploaded_by'] !== caller.id) {
    throw new HttpError(403, 'You can only change files you uploaded.');
  }
}

export async function updateMedia(caller: Caller, id: string, body: unknown): Promise<MediaDetail> {
  if (!isObj(body)) throw new HttpError(400, 'Invalid request.');
  const row = await loadRow(id);
  assertCanManage(caller, row);
  const pct = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(100, Math.max(0, Math.round(v))) : 50);
  const focal = isObj(body['focal']) ? body['focal'] : {};
  check(
    await db()
      .from('media')
      .update({
        alt: text(body['alt'], 300),
        caption: text(body['caption'], 500),
        credit: text(body['credit'], 200),
        focal_x: pct(focal['x']),
        focal_y: pct(focal['y']),
      })
      .eq('id', id),
  );
  return getMedia(id);
}

/** Refuses while anything still shows the file, so a delete can't leave broken images on the site. */
export async function deleteMedia(caller: Caller, id: string): Promise<void> {
  const row = await loadRow(id);
  assertCanManage(caller, row);
  const u = (await usage()).get(id);
  const uses = (u?.posts.length ?? 0) + (u?.other ?? 0);
  if (uses) throw new HttpError(409, `This file is used in ${uses} ${uses === 1 ? 'place' : 'places'}. Remove it there first.`);
  const { error } = await db().storage.from(BUCKET).remove([row['path'] as string]);
  if (error) throw error;
  check(await db().from('media').delete().eq('id', id));
}
