import { Component, inject, input, signal } from '@angular/core';

import { BlogApi } from '../../../core/services/blog-api.service';
import { Icon } from '../../../shared/components/icon/icon';

/** "Was this helpful?" thumbs. Votes are counted per post for the backoffice dashboard. */
@Component({
  selector: 'app-helpful-vote',
  imports: [Icon],
  template: `
    @if (vote()) {
      <p role="status" class="text-body-md text-on-surface-variant">Thanks for the feedback!</p>
    } @else {
      <div class="flex items-center gap-gutter-sm" role="group" aria-labelledby="helpful-label">
        <span id="helpful-label" class="text-body-md text-on-surface-variant">Was this helpful?</span>
        <button type="button" class="icon-btn border border-outline-variant" (click)="send('up')" aria-label="Yes, this was helpful">
          <app-icon name="thumbs-up" class="size-4" />
        </button>
        <button type="button" class="icon-btn border border-outline-variant" (click)="send('down')" aria-label="No, this was not helpful">
          <app-icon name="thumbs-down" class="size-4" />
        </button>
      </div>
    }
  `,
})
export class HelpfulVote {
  private readonly api = inject(BlogApi);

  readonly slug = input.required<string>();
  protected readonly vote = signal<'up' | 'down' | null>(null);

  protected send(vote: 'up' | 'down'): void {
    this.vote.set(vote);
    // Fire and forget: a lost vote isn't worth bothering the reader about.
    this.api.helpful(this.slug(), vote === 'up').subscribe({ error: () => undefined });
  }
}
