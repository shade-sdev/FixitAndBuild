import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

/**
 * Numbered pagination with real links (`?page=N`) so search engines can crawl every page.
 * Shows first, last, current ±1, with gaps collapsed to "…".
 */
@Component({
  selector: 'app-pager',
  imports: [RouterLink],
  template: `
    @if (pageCount() > 1) {
      <nav aria-label="Pagination" class="flex flex-wrap items-center justify-center gap-gutter-xs font-mono text-mono-sm tabular-nums">
        @if (page() > 1) {
          <a [routerLink]="[]" [queryParams]="{ page: page() === 2 ? null : page() - 1 }" rel="prev" class="inline-flex h-11 items-center rounded-full px-3 font-body text-label-lg hover:bg-surface-container-low">← Previous</a>
        }
        @for (item of items(); track $index) {
          @if (item === null) {
            <span class="px-2 text-on-surface-variant" aria-hidden="true">…</span>
          } @else if (item === page()) {
            <a [routerLink]="[]" [queryParams]="{ page: item === 1 ? null : item }" aria-current="page" class="inline-flex size-11 items-center justify-center rounded-full bg-primary text-on-primary">
              <span class="sr-only">Page </span>{{ item }}
            </a>
          } @else {
            <a [routerLink]="[]" [queryParams]="{ page: item === 1 ? null : item }" class="inline-flex size-11 items-center justify-center rounded-full hover:bg-surface-container-low">
              <span class="sr-only">Page </span>{{ item }}
            </a>
          }
        }
        @if (page() < pageCount()) {
          <a [routerLink]="[]" [queryParams]="{ page: page() + 1 }" rel="next" class="inline-flex h-11 items-center rounded-full px-3 font-body text-label-lg hover:bg-surface-container-low">Next →</a>
        }
      </nav>
    }
  `,
})
export class Pager {
  readonly page = input.required<number>();
  readonly pageCount = input.required<number>();

  protected readonly items = computed<(number | null)[]>(() => {
    const current = this.page();
    const last = this.pageCount();
    const wanted = [...new Set([1, current - 1, current, current + 1, last])].filter((n) => n >= 1 && n <= last).sort((a, b) => a - b);
    const result: (number | null)[] = [];
    wanted.forEach((n, i) => {
      if (i > 0 && n - wanted[i - 1] > 1) result.push(null);
      result.push(n);
    });
    return result;
  });
}
