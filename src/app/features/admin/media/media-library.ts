import { DOCUMENT } from '@angular/common';
import { Component, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';

import { MediaItem } from '../../../core/models/admin';
import { MediaBrowser } from '../shared/media-browser';
import { MediaDetails } from './media-details';

@Component({
  selector: 'app-media-library',
  imports: [MediaBrowser, MediaDetails],
  template: `
    <div class="mx-auto flex max-w-[1400px] flex-col gap-gutter-lg">
      <div>
        <h1 class="font-headline text-headline-lg">Media library</h1>
        <p class="text-body-md text-on-surface-variant">Images and videos for posts, stored in Supabase. Choose a file to describe it and set its focal point.</p>
      </div>
      <div class="grid grid-cols-1 items-start gap-gutter-lg xl:grid-cols-[1fr_380px]">
        <app-media-browser idPrefix="library" [selectedId]="selected()?.id ?? null" (choose)="selected.set($event)" (uploaded)="selected.set($event[0] ?? null)" />
        <aside class="admin-panel p-gutter-lg xl:sticky xl:top-20" aria-label="File details">
          @if (selected(); as s) {
            <app-media-details [mediaId]="s.id" (changed)="browser()?.reload()" (deleted)="onDeleted()" />
          } @else {
            <p class="text-body-md text-on-surface-variant">Choose a file to see its details.</p>
          }
        </aside>
      </div>
    </div>
  `,
})
export class MediaLibrary {
  protected readonly selected = signal<MediaItem | null>(null);
  protected readonly browser = viewChild(MediaBrowser);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  /** The deleted file's tile and details are gone: put focus on the library's search box. */
  protected onDeleted(): void {
    this.selected.set(null);
    this.browser()?.reload();
    afterNextRender(() => this.document.getElementById('library-search')?.focus(), { injector: this.injector });
  }
}
