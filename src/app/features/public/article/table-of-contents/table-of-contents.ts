import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, afterNextRender, computed, inject, input, signal } from '@angular/core';

import { TocEntry } from '../../../../core/content/post-layout';
import { Icon } from '../../../../shared/components/icon/icon';

/**
 * Table of contents.
 * - `inline`: collapsible box at the top of the article (all screen sizes).
 * - `sticky`: sidebar list that highlights the section being read.
 */
@Component({
  selector: 'app-table-of-contents',
  imports: [Icon],
  template: `
    @if (variant() === 'inline') {
      <details open class="group rounded-lg border border-outline-variant bg-surface-container-low p-gutter-md">
        <summary class="flex cursor-pointer list-none items-center justify-between text-title-md [&::-webkit-details-marker]:hidden">
          <span class="flex items-center gap-2"><app-icon name="list-ordered" class="size-4" /> Table of contents</span>
          <app-icon name="chevron-down" class="size-4 transition-transform group-open:rotate-180" />
        </summary>
        <ol class="mt-gutter-sm flex list-inside list-decimal flex-col gap-1.5 text-body-md text-on-surface-variant">
          @for (e of topLevel(); track e.id) {
            <li><a [href]="'#' + e.id" class="hover:text-primary">{{ e.text }}</a></li>
          }
        </ol>
      </details>
    } @else {
      <nav aria-labelledby="toc-title" class="card w-[300px] p-gutter-md">
        <h2 id="toc-title" class="mb-gutter-sm label-caps text-on-surface-variant">On this page</h2>
        <ol class="flex flex-col border-l border-outline-variant text-body-sm">
          @for (e of entries(); track e.id) {
            <li>
              <a
                [href]="'#' + e.id"
                class="-ml-px block border-l-2 py-1.5 transition-colors hover:text-primary"
                [class]="(active() === e.id ? 'border-primary font-semibold text-primary' : 'border-transparent text-on-surface-variant') + (e.level === 3 ? ' pl-6' : ' pl-3')"
                [attr.aria-current]="active() === e.id ? 'location' : null"
              >{{ e.text }}</a>
            </li>
          }
        </ol>
      </nav>
    }
  `,
})
export class TableOfContents {
  readonly entries = input.required<TocEntry[]>();
  readonly variant = input<'inline' | 'sticky'>('inline');

  protected readonly active = signal<string | null>(null);
  protected readonly topLevel = computed(() => this.entries().filter((e) => e.level === 2));

  constructor() {
    const document = inject(DOCUMENT);
    const destroyRef = inject(DestroyRef);

    afterNextRender(() => {
      if (this.variant() !== 'sticky' || typeof IntersectionObserver === 'undefined') return;
      const observer = new IntersectionObserver(
        (records) => {
          const visible = records.filter((r) => r.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
          if (visible[0]) this.active.set(visible[0].target.id);
        },
        // A section counts as "current" while its heading is in the top third of the viewport.
        { rootMargin: '-96px 0px -66% 0px' },
      );
      this.entries()
        .map((e) => document.getElementById(e.id))
        .forEach((el) => el && observer.observe(el));
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }
}
