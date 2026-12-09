import { Service, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { MEDIA_MAX_BYTES, MEDIA_MIME, MediaItem } from '../models/admin';
import { AdminApi, adminError } from './admin-api.service';

/** Photos bigger than this on their long side are scaled down before upload (sharp on retina, still light). */
const MAX_DIMENSION = 2400;
const QUALITY = 0.86;

export interface UploadJob {
  id: number;
  filename: string;
  /** 0–100 */
  progress: number;
  status: 'uploading' | 'done' | 'error';
  error?: string;
  item?: MediaItem;
}

export const MEDIA_ACCEPT = Object.keys(MEDIA_MIME).join(',');

/**
 * Uploads files to the media library: asks the API for a signed URL, PUTs the file straight to
 * Supabase Storage (with progress), then registers it. Large JPEG/PNG/WebP photos are resized in
 * the browser first. Jobs are shared so the library and the picker show the same progress.
 */
@Service()
export class MediaUpload {
  private readonly api = inject(AdminApi);
  private nextId = 0;

  readonly jobs = signal<UploadJob[]>([]);

  /** Uploads files one after another; resolves with the ones that succeeded. */
  async upload(files: FileList | File[]): Promise<MediaItem[]> {
    const list = Array.from(files);
    const jobs = list.map((f) => ({ id: this.nextId++, filename: f.name, progress: 0, status: 'uploading' as const }));
    this.jobs.update((js) => [...jobs, ...js].slice(0, 12));
    const done: MediaItem[] = [];
    for (const [i, file] of list.entries()) {
      const id = jobs[i]!.id;
      try {
        const item = await this.uploadOne(file, (p) => this.patch(id, { progress: p }));
        this.patch(id, { status: 'done', progress: 100, item });
        done.push(item);
      } catch (err) {
        this.patch(id, { status: 'error', error: adminError(err, `${file.name} couldn’t be uploaded.`) });
      }
    }
    return done;
  }

  clearFinished(): void {
    this.jobs.update((js) => js.filter((j) => j.status === 'uploading'));
  }

  private patch(id: number, change: Partial<UploadJob>): void {
    this.jobs.update((js) => js.map((j) => (j.id === id ? { ...j, ...change } : j)));
  }

  private async uploadOne(original: File, progress: (pct: number) => void): Promise<MediaItem> {
    if (!MEDIA_MIME[original.type]) throw new Error(`${original.name}: use JPEG, PNG, WebP, AVIF, GIF, MP4 or WebM.`);
    const kind = MEDIA_MIME[original.type];
    const prepared = kind === 'image' ? await prepareImage(original) : { file: original, width: null, height: null };
    const meta = kind === 'video' ? await videoMeta(original) : { width: prepared.width, height: prepared.height, duration: null };
    const file = prepared.file;
    if (file.size > MEDIA_MAX_BYTES) throw new Error(`${original.name} is larger than ${MEDIA_MAX_BYTES / 1024 / 1024} MB.`);

    const ticket = await firstValueFrom(this.api.uploadTicket({ filename: original.name, mime: file.type, size: file.size }));
    await put(ticket.signedUrl, file, progress);
    return firstValueFrom(
      this.api.registerMedia({
        path: ticket.path,
        filename: original.name,
        mime: file.type,
        size: file.size,
        width: meta.width,
        height: meta.height,
        duration: meta.duration,
        alt: '',
      }),
    );
  }
}

/** PUT with upload progress (fetch can't report it). The signed URL carries its own token. */
function put(url: string, file: File, progress: (pct: number) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', url);
    xhr.setRequestHeader('content-type', file.type);
    xhr.setRequestHeader('cache-control', 'max-age=31536000');
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.upload.onprogress = (e) => e.lengthComputable && progress(Math.round((e.loaded / e.total) * 100));
    xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`${file.name}: storage refused the upload (${xhr.status}).`)));
    xhr.onerror = () => reject(new Error(`${file.name}: the upload was interrupted. Check your connection.`));
    xhr.send(file);
  });
}

/** Scales big photos down; keeps GIF/AVIF and small images as they are. */
async function prepareImage(file: File): Promise<{ file: File; width: number | null; height: number | null }> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    throw new Error(`${file.name} couldn’t be read as an image.`);
  }
  const { width, height } = bitmap;
  const resizable = ['image/jpeg', 'image/png', 'image/webp'].includes(file.type);
  if (!resizable || Math.max(width, height) <= MAX_DIMENSION) {
    bitmap.close();
    return { file, width, height };
  }
  const scale = MAX_DIMENSION / Math.max(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bitmap.close();
    return { file, width, height };
  }
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/webp', QUALITY));
  if (!blob || blob.type !== 'image/webp') return { file, width, height };
  const name = file.name.replace(/\.[^.]+$/, '') + '.webp';
  return { file: new File([blob], name, { type: 'image/webp' }), width: canvas.width, height: canvas.height };
}

function videoMeta(file: File): Promise<{ width: number | null; height: number | null; duration: number | null }> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    const done = (v: { width: number | null; height: number | null; duration: number | null }) => {
      URL.revokeObjectURL(url);
      resolve(v);
    };
    video.preload = 'metadata';
    video.onloadedmetadata = () =>
      done({
        width: video.videoWidth || null,
        height: video.videoHeight || null,
        duration: Number.isFinite(video.duration) ? video.duration : null,
      });
    video.onerror = () => done({ width: null, height: null, duration: null });
    video.src = url;
  });
}
