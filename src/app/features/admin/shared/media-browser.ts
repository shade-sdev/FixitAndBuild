import { DecimalPipe } from '@angular/common';
import { Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

import { MediaItem, MediaKind, MediaSort } from '../../../core/models/admin';
import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { MEDIA_ACCEPT, MediaUpload } from '../../../core/services/media-upload.service';
import { Icon } from '../../../shared/components/icon/icon';
import { FileSizePipe } from './file-size.pipe';

/**
 * Upload area, filters and file grid. Used by the media library page and the picker dialog.
 * Emits the chosen file; selection styling follows `selectedId`.
 */
@Component({
  selector: 'app-media-browser',
  imports: [Icon, DecimalPipe, FileSizePipe],
  templateUrl: './media-browser.html',
  host: { class: 'flex flex-col gap-gutter-md' },
})
export class MediaBrowser {
  private readonly api = inject(AdminApi);
  protected readonly uploads = inject(MediaUpload);

  /** Restrict to one kind (the picker asks for images). */
  readonly onlyKind = input<MediaKind | null>(null);
  readonly selectedId = input<string | null>(null);
  /** Unique prefix for element ids (the library and an open picker can coexist). */
  readonly idPrefix = input('media');
  readonly choose = output<MediaItem>();
  readonly uploaded = output<MediaItem[]>();

  protected readonly accept = MEDIA_ACCEPT;
  protected readonly kind = signal<MediaKind | ''>('');
  protected readonly q = signal('');
  protected readonly unused = signal(false);
  protected readonly sort = signal<MediaSort>('newest');
  protected readonly page = signal(1);
  protected readonly dragging = signal(false);

  private readonly query = computed(() => ({
    kind: this.onlyKind() ?? this.kind(),
    q: this.q(),
    unused: this.unused(),
    sort: this.sort(),
    page: this.page(),
  }));
  protected readonly list = rxResource({ params: () => this.query(), stream: ({ params }) => this.api.media(params) });
  protected readonly error = computed(() => (this.list.error() ? adminError(this.list.error()) : null));
  protected readonly accepted = computed(() => (this.onlyKind() === 'image' ? MEDIA_ACCEPT.split(',').filter((t) => t.startsWith('image/')).join(',') : MEDIA_ACCEPT));

  /** Refresh after an external change (edit or delete in the details panel). */
  reload(): void {
    this.list.reload();
  }

  protected async upload(files: FileList | null): Promise<void> {
    if (!files?.length) return;
    const items = await this.uploads.upload(files);
    if (items.length) {
      this.page.set(1);
      this.sort.set('newest');
      this.list.reload();
      this.uploaded.emit(items);
    }
  }

  protected onPick(event: Event): void {
    const input = event.target as HTMLInputElement;
    void this.upload(input.files).finally(() => (input.value = ''));
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    void this.upload(event.dataTransfer?.files ?? null);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  protected setKind(value: string): void {
    this.kind.set(value === 'image' || value === 'video' ? value : '');
    this.page.set(1);
  }

  protected setQuery(event: Event): void {
    this.q.set(this.value(event));
    this.page.set(1);
  }

  protected setUnused(event: Event): void {
    this.unused.set((event.target as HTMLInputElement).checked);
    this.page.set(1);
  }

  protected setSort(event: Event): void {
    const v = this.value(event);
    this.sort.set(v === 'largest' || v === 'used' ? v : 'newest');
    this.page.set(1);
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected duration(seconds: number | null): string {
    if (!seconds) return '';
    const s = Math.round(seconds);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  }
}
