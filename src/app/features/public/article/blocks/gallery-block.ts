import { NgOptimizedImage } from '@angular/common';
import { Component, ElementRef, computed, input, signal, viewChild } from '@angular/core';

import { GalleryBlock as GalleryBlockData } from '../../../../core/models/content';
import { Icon } from '../../../../shared/components/icon/icon';

/** Image grid; each image opens a full-screen lightbox (native dialog: focus trap and Esc built in). */
@Component({
  selector: 'app-gallery-block',
  imports: [NgOptimizedImage, Icon],
  template: `
    @let g = block();
    <figure class="flex flex-col gap-gutter-xs">
      <ul class="grid gap-gutter-sm" [class]="g.images.length === 2 ? 'grid-cols-2' : 'grid-cols-2 sm:grid-cols-3'">
        @for (image of g.images; track image.src; let i = $index) {
          <li>
            <button
              type="button"
              (click)="open(i)"
              class="group relative block aspect-square w-full overflow-hidden rounded-md border border-outline-variant"
              [attr.aria-label]="'Enlarge image: ' + image.alt"
            >
              <img [ngSrc]="image.src" [alt]="image.alt" fill sizes="(min-width: 768px) 20vw, 50vw" class="object-cover transition-transform duration-[400ms] ease-card group-hover:scale-[1.04]" />
            </button>
          </li>
        }
      </ul>
      <figcaption class="flex items-center gap-1 text-body-sm text-on-surface-variant">
        <app-icon name="maximize" class="size-3.5" />
        {{ g.caption ?? 'Select a photo to enlarge it.' }}
      </figcaption>
    </figure>

    <dialog #lightbox [attr.aria-label]="'Image ' + (index() + 1) + ' of ' + g.images.length" class="m-auto max-h-none max-w-none bg-transparent p-0 backdrop:bg-black/90" (close)="index.set(0)">
      @if (current(); as image) {
        <div class="flex h-dvh w-screen flex-col items-center justify-center gap-gutter-sm p-gutter-lg text-white">
          <div class="relative h-[80dvh] w-full max-w-6xl">
            <img [ngSrc]="image.src" [alt]="image.alt" fill sizes="100vw" class="object-contain" />
          </div>
          <p class="text-body-md">{{ image.caption ?? image.alt }}</p>
          <div class="flex gap-gutter-sm">
            <button type="button" class="icon-btn bg-white/10 text-white hover:bg-white/20" (click)="step(-1)" aria-label="Previous image"><app-icon name="chevron-left" class="size-5" /></button>
            <button type="button" class="icon-btn bg-white/10 text-white hover:bg-white/20" (click)="close()" aria-label="Close"><app-icon name="x" class="size-5" /></button>
            <button type="button" class="icon-btn bg-white/10 text-white hover:bg-white/20" (click)="step(1)" aria-label="Next image"><app-icon name="chevron-right" class="size-5" /></button>
          </div>
        </div>
      }
    </dialog>
  `,
})
export class GalleryBlock {
  readonly block = input.required<GalleryBlockData>();
  protected readonly index = signal(0);
  protected readonly current = computed(() => this.block().images[this.index()]);
  private readonly lightbox = viewChild.required<ElementRef<HTMLDialogElement>>('lightbox');

  protected open(i: number): void {
    this.index.set(i);
    this.lightbox().nativeElement.showModal();
  }

  protected close(): void {
    this.lightbox().nativeElement.close();
  }

  protected step(delta: number): void {
    const count = this.block().images.length;
    this.index.update((i) => (i + delta + count) % count);
  }
}
