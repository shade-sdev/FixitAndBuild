import { DOCUMENT } from '@angular/common';
import { Component, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import {
  AiPost,
  ImageSpot,
  Placement,
  blockLabel,
  isPending,
  matchFiles,
  moveImage,
  parseAiPost,
  pendingImage,
  refKey,
  replaceImage,
  resolveImages,
  spotOf,
  withoutPending,
} from '../../../core/content/ai-import';
import { writerPrompt } from '../../../core/content/ai-prompts';
import { Block, ImageRef } from '../../../core/models/content';
import { AdminApi } from '../../../core/services/admin-api.service';
import { MediaUpload } from '../../../core/services/media-upload.service';
import { ToastService } from '../../../core/services/toast.service';
import { Icon } from '../../../shared/components/icon/icon';
import { CopyPrompt } from '../shared/copy-prompt';
import { MediaPicker } from '../shared/media-picker';
import { DraftReview, ImportDraft } from './draft-review';
import { IMAGE_ACCEPT, imageFromMedia } from './media-image';

interface Photo {
  ref: string;
  filename: string;
  image: ImageRef;
}

/** A photo in the post being checked: one you gave, or one the AI asked for. */
interface Row {
  ref: string;
  /** File name of the photo given; null while a photo the AI asked for is still missing. */
  filename: string | null;
  /** The real image, or a stand-in (pendingImage) for a photo still to add. */
  image: ImageRef;
  /** The AI asked for this photo (it wasn't attached). */
  requested: boolean;
}

interface RowView extends Row {
  missing: boolean;
  /** Select value: "hero", "none", "after:3", or "block:5" (inside a steps/gallery/product block). */
  value: string;
  /** Label for a "block:N" value, which isn't one of the regular choices. */
  inside: string | null;
  ai: Placement | null;
}

const CONFIDENCE = {
  high: 'High confidence',
  medium: 'Medium confidence',
  low: 'Low confidence: check this one',
} as const;

/**
 * AI Writer: your notes and photos → one prompt for any AI chat (photos attached there) → paste the
 * answer → check where the photos went and add any the AI asked for → create the post as a draft.
 */
@Component({
  selector: 'app-ai-writer',
  imports: [Icon, CopyPrompt, DraftReview],
  templateUrl: './ai-writer.html',
})
export class AiWriter {
  private readonly api = inject(AdminApi);
  private readonly uploads = inject(MediaUpload);
  private readonly picker = inject(MediaPicker);
  private readonly toast = inject(ToastService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  private readonly categories = rxResource({ stream: () => this.api.categories() });
  protected readonly accept = IMAGE_ACCEPT;
  protected readonly confidence = CONFIDENCE;

  // ── 1. Notes and photos ──

  protected readonly notes = signal('');
  protected readonly photos = signal<Photo[]>([]);
  protected readonly suggestPhotos = signal(true);
  protected readonly uploading = signal(false);
  protected readonly notesError = signal(false);
  protected readonly prompt = () =>
    writerPrompt(
      this.notes(),
      this.photos().map((p) => ({ ref: p.ref, filename: p.filename, alt: p.image.alt })),
      this.categories.value() ?? [],
      this.suggestPhotos(),
    );
  /** The prompt is useless without notes; say so instead of copying an empty one. */
  protected readonly canCopy = computed(() => !!this.notes().trim());

  // ── 2. The answer ──

  protected readonly answer = signal('');
  protected readonly parseError = signal<string | null>(null);
  protected readonly post = signal<AiPost | null>(null);
  protected readonly errors = signal<string[]>([]);

  // ── 3. The post as it is now, after any moves and added photos ──

  protected readonly hero = signal<ImageRef | null>(null);
  protected readonly blocks = signal<Block[]>([]);
  protected readonly rows = signal<Row[]>([]);
  protected readonly uploadNote = signal('');

  protected readonly blockOptions = computed(() =>
    this.blocks().map((b, i) => ({ value: `after:${i}`, label: `After ${blockLabel(b, i)}` })),
  );
  protected readonly rowViews = computed<RowView[]>(() => {
    const hero = this.hero();
    const blocks = this.blocks();
    const ai = this.post()?.placements ?? [];
    return this.rows().map((r) => {
      const spot = spotOf(r.image.src, hero, blocks);
      const { value, inside } = this.selectValue(spot, r.image.src, blocks);
      return {
        ...r,
        missing: isPending(r.image.src),
        value,
        inside,
        ai: r.requested ? null : (ai.find((a) => a.ref === r.ref) ?? null),
      };
    });
  });
  /** Photos the AI asked for that are still in the post without a picture. */
  protected readonly stillToAdd = computed(
    () => this.rowViews().filter((r) => r.missing && r.value !== 'none').length,
  );
  protected readonly draft = computed<ImportDraft | null>(() => {
    const p = this.post();
    if (!p) return null;
    const { hero, blocks } = withoutPending(this.hero(), this.blocks());
    return {
      title: p.title,
      subtitle: p.subtitle,
      excerpt: p.excerpt,
      category: p.category,
      tags: p.tags,
      seo: p.seo,
      hero,
      blocks,
    };
  });

  private selectValue(
    spot: ImageSpot,
    src: string,
    blocks: Block[],
  ): { value: string; inside: string | null } {
    if (spot === 'hero' || spot === 'none') return { value: spot, inside: null };
    const i = Number(spot.slice(6));
    const b = blocks[i]!;
    if (b.type === 'image' && b.image.src === src && i > 0)
      return { value: `after:${i - 1}`, inside: null };
    if (b.type === 'image') return { value: spot, inside: 'At the very start of the post' };
    return { value: spot, inside: `Inside ${blockLabel(b, i)}` };
  }

  // ── Step 1 ──

  protected setNotes(event: Event): void {
    this.notes.set((event.target as HTMLTextAreaElement).value);
    if (this.notesError() && this.notes().trim()) this.notesError.set(false);
  }

  protected setSuggest(event: Event): void {
    this.suggestPhotos.set((event.target as HTMLInputElement).checked);
  }

  private addPhotos(added: { filename: string; image: ImageRef }[]): void {
    this.photos.update((list) => {
      const next = [...list];
      for (const a of added) {
        if (next.some((p) => p.image.src === a.image.src)) continue;
        const base = refKey(a.filename) || 'photo';
        let ref = base;
        for (let n = 2; next.some((p) => p.ref === ref); n++) ref = `${base}-${n}`;
        next.push({ ref, filename: a.filename, image: a.image });
      }
      return next;
    });
  }

  protected async upload(event: Event): Promise<void> {
    const files = this.takeFiles(event);
    if (!files.length) return;
    this.uploading.set(true);
    try {
      const items = await this.uploads.upload(files);
      this.addPhotos(
        items.map((item) => ({ filename: item.filename, image: imageFromMedia(item) })),
      );
    } finally {
      this.uploading.set(false);
    }
  }

  protected async fromLibrary(): Promise<void> {
    const picked = await this.picker.openFile('Add a photo from the library');
    if (picked) this.addPhotos([picked]);
    this.focus('writer-library');
  }

  protected removePhoto(ref: string): void {
    this.photos.update((list) => list.filter((p) => p.ref !== ref));
    this.focus('writer-library');
  }

  protected needNotes(): void {
    this.notesError.set(true);
    this.document.getElementById('writer-notes')?.focus();
  }

  // ── Step 2 ──

  protected setAnswer(event: Event): void {
    this.answer.set((event.target as HTMLTextAreaElement).value);
    if (this.parseError()) this.parseError.set(null);
  }

  protected check(): void {
    const result = parseAiPost(this.answer());
    if (!result.ok) {
      this.parseError.set(result.error);
      this.document.getElementById('writer-answer')?.focus();
      return;
    }
    const given = this.photos();
    const rows: Row[] = given.map((p) => ({ ...p, requested: false }));
    const map = new Map(given.map((p) => [p.ref, p.image]));
    for (const slot of result.post.slots) {
      if (map.has(slot.ref)) continue;
      const image = pendingImage(slot.ref, slot.alt);
      map.set(slot.ref, image);
      rows.push({ ref: slot.ref, filename: null, image, requested: true });
    }
    const resolved = resolveImages(result.post, map);
    this.parseError.set(null);
    this.post.set(result.post);
    this.rows.set(rows);
    this.hero.set(resolved.hero);
    this.blocks.set(resolved.blocks);
    this.errors.set(resolved.errors);
    this.uploadNote.set('');
    this.focus('writer-step-photos');
  }

  protected startOver(): void {
    this.post.set(null);
    this.answer.set('');
    this.rows.set([]);
    this.focus('writer-answer');
  }

  // ── Step 3 ──

  protected move(row: Row, event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    const target =
      value === 'hero'
        ? ({ to: 'hero' } as const)
        : value === 'none'
          ? ({ to: 'none' } as const)
          : value.startsWith('after:')
            ? ({ to: 'after', index: Number(value.slice(6)) } as const)
            : null;
    if (!target) return;
    const next = moveImage(row.image, target, this.hero(), this.blocks());
    this.hero.set(next.hero);
    this.blocks.set(next.blocks);
  }

  /** Puts a photo into a spot the AI asked for (or swaps the one there). */
  private fill(ref: string, image: ImageRef, filename: string): void {
    const row = this.rows().find((r) => r.ref === ref);
    if (!row) return;
    const placed = { ...image, alt: row.image.alt || image.alt };
    const next = replaceImage(row.image.src, placed, this.hero(), this.blocks());
    this.hero.set(next.hero);
    this.blocks.set(next.blocks);
    this.rows.update((list) =>
      list.map((r) => (r.ref === ref ? { ...r, image: placed, filename } : r)),
    );
  }

  protected async choose(row: RowView, i: number): Promise<void> {
    const picked = await this.picker.openFile(
      `Photo for “${row.ref}”${row.image.alt ? `: ${row.image.alt}` : ''}`,
    );
    if (picked) this.fill(row.ref, picked.image, picked.filename);
    this.focus(`writer-choose-${i}`);
  }

  protected clear(row: RowView, i: number): void {
    const pending = pendingImage(row.ref, row.image.alt);
    const next = replaceImage(row.image.src, pending, this.hero(), this.blocks());
    this.hero.set(next.hero);
    this.blocks.set(next.blocks);
    this.rows.update((list) =>
      list.map((r) => (r.ref === row.ref ? { ...r, image: pending, filename: null } : r)),
    );
    this.toast.show(`Photo removed from “${row.ref}”.`);
    this.focus(`writer-choose-${i}`);
  }

  /** Uploads several photos at once: files named after a ref fill that spot; the rest join the list. */
  protected async uploadMore(event: Event): Promise<void> {
    const files = this.takeFiles(event);
    if (!files.length) return;
    this.uploading.set(true);
    try {
      const items = await this.uploads.upload(files);
      const open = this.rowViews()
        .filter((r) => r.missing)
        .map((r) => r.ref);
      const pairs = matchFiles(open, items);
      pairs.forEach((item, ref) => this.fill(ref, imageFromMedia(item), item.filename));
      const used = new Set([...pairs.values()]);
      const rest = items.filter((item) => !used.has(item));
      this.rows.update((list) => {
        const next = [...list];
        for (const item of rest) {
          const base = refKey(item.filename) || 'photo';
          let ref = base;
          for (let n = 2; next.some((r) => r.ref === ref); n++) ref = `${base}-${n}`;
          next.push({
            ref,
            filename: item.filename,
            image: imageFromMedia(item),
            requested: false,
          });
        }
        return next;
      });
      this.uploadNote.set(
        `${pairs.size} of ${items.length} ${items.length === 1 ? 'photo' : 'photos'} matched a spot by file name.` +
          (rest.length
            ? ` ${rest.length === 1 ? 'The other one is' : `The other ${rest.length} are`} in the list as “Not used”: choose a position.`
            : ''),
      );
    } finally {
      this.uploading.set(false);
    }
  }

  private takeFiles(event: Event): File[] {
    const el = event.target as HTMLInputElement;
    const files = el.files ? Array.from(el.files) : [];
    el.value = '';
    return files;
  }

  private focus(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus(), { injector: this.injector });
  }
}
