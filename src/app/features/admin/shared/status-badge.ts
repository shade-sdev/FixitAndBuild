import { Component, computed, input } from '@angular/core';

import { POST_STATE_LABELS, PostState } from '../../../core/models/admin';

const TONE: Record<PostState, string> = {
  published: 'bg-cat-home-bg text-cat-home-text',
  scheduled: 'bg-cat-tech-bg text-cat-tech-text',
  review: 'bg-cat-diy-bg text-cat-diy-text',
  draft: 'bg-cat-guides-bg text-cat-guides-text',
  archived: 'bg-cat-guides-bg text-cat-guides-text',
  trash: 'bg-cat-build-bg text-cat-build-text',
};

/** Post status chip. Colours come from the category palette, which has AA contrast in both themes. */
@Component({
  selector: 'app-status-badge',
  template: `<span class="inline-flex items-center rounded-full px-2 py-0.5 text-label-sm font-semibold whitespace-nowrap" [class]="tone()">{{ label() }}</span>`,
})
export class StatusBadge {
  readonly state = input.required<PostState>();
  protected readonly label = computed(() => POST_STATE_LABELS[this.state()]);
  protected readonly tone = computed(() => TONE[this.state()]);
}

/** SEO score out of 100, coloured by band. */
@Component({
  selector: 'app-seo-score',
  template: `
    @if (score() === null) {
      <span class="text-on-surface-variant">—</span>
    } @else {
      <span class="inline-flex min-w-9 items-center justify-center rounded-full px-2 py-0.5 font-mono text-mono-sm" [class]="tone()">
        {{ score() }}<span class="sr-only"> out of 100</span>
      </span>
    }
  `,
})
export class SeoScore {
  readonly score = input.required<number | null>();
  protected readonly tone = computed(() => {
    const s = this.score() ?? 0;
    return s >= 80 ? 'bg-cat-home-bg text-cat-home-text' : s >= 60 ? 'bg-cat-diy-bg text-cat-diy-text' : 'bg-cat-build-bg text-cat-build-text';
  });
}
