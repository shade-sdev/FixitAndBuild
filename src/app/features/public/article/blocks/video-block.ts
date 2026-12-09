import { NgOptimizedImage } from '@angular/common';
import { Component, computed, inject, input, signal } from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

import { VideoBlock as VideoBlockData } from '../../../../core/models/content';
import { Icon } from '../../../../shared/components/icon/icon';

/** Extracts the id from youtube.com/watch?v=, youtu.be/ and /shorts/ URLs. */
export function youtubeId(url: string): string | null {
  const match = url.match(/(?:youtube\.com\/(?:watch\?v=|shorts\/|embed\/)|youtu\.be\/)([\w-]{11})/);
  return match?.[1] ?? null;
}

/**
 * Lightweight video: shows the poster and only loads the YouTube player (privacy-enhanced domain)
 * after the reader presses play, keeping ~1 MB of player script off the initial page load.
 */
@Component({
  selector: 'app-video-block',
  imports: [NgOptimizedImage, Icon],
  template: `
    @let v = block();
    <figure class="flex flex-col gap-gutter-xs">
      <div class="relative aspect-video overflow-hidden rounded-lg border border-outline-variant bg-code-bg">
        @if (playing()) {
          @if (embedUrl(); as src) {
            <iframe
              [src]="src"
              [title]="v.title"
              class="absolute inset-0 size-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowfullscreen
            ></iframe>
          } @else {
            <video [src]="v.url" controls autoplay class="absolute inset-0 size-full" [attr.aria-label]="v.title"></video>
          }
        } @else {
          @if (v.poster) {
            <img [ngSrc]="v.poster.src" [alt]="v.poster.alt" fill sizes="(min-width: 1280px) 50vw, 100vw" class="object-cover" />
          }
          <div class="absolute inset-0 flex items-center justify-center bg-black/30">
            <button
              type="button"
              (click)="playing.set(true)"
              class="inline-flex size-16 items-center justify-center rounded-full bg-white/95 text-[#111] shadow-md transition-transform hover:scale-105"
              [attr.aria-label]="'Play video: ' + v.title"
            >
              <app-icon name="play" class="ml-1 size-7" />
            </button>
          </div>
          @if (v.duration) {
            <span class="absolute right-3 bottom-3 rounded-sm bg-code-bg/85 px-2 py-0.5 font-mono text-mono-sm text-code-text tabular-nums">{{ v.duration }}</span>
          }
        }
      </div>
      @if (v.caption) {
        <figcaption class="text-body-sm text-on-surface-variant">{{ v.caption }}</figcaption>
      }
    </figure>
  `,
})
export class VideoBlock {
  private readonly sanitizer = inject(DomSanitizer);

  readonly block = input.required<VideoBlockData>();
  protected readonly playing = signal(false);

  // Only ever a youtube-nocookie.com URL built from a validated 11-character id.
  protected readonly embedUrl = computed<SafeResourceUrl | null>(() => {
    const id = youtubeId(this.block().url);
    return id
      ? this.sanitizer.bypassSecurityTrustResourceUrl(`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`)
      : null;
  });
}
