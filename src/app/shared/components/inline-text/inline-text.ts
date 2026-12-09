import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { parseInline } from '../../../core/content/inline-markdown';

/** Renders post text with the safe inline Markdown subset (bold, italic, code, links). */
@Component({
  selector: 'app-inline-text',
  imports: [RouterLink],
  template: `
    @for (seg of segments(); track $index) {
      @switch (seg.kind) {
        @case ('strong') {
          <strong class="font-semibold">{{ seg.text }}</strong>
        }
        @case ('em') {
          <em>{{ seg.text }}</em>
        }
        @case ('code') {
          <code class="rounded-sm bg-surface-container-high px-1.5 py-0.5 font-mono text-[0.85em]">{{ seg.text }}</code>
        }
        @case ('link') {
          @if (seg.external) {
            <a class="link-inline" [href]="seg.href" target="_blank" [attr.rel]="seg.sponsored ? 'sponsored noopener' : 'noopener'">{{ seg.text }}</a>
          } @else if (seg.href.startsWith('/')) {
            <a class="link-inline" [routerLink]="seg.href">{{ seg.text }}</a>
          } @else {
            <a class="link-inline" [href]="seg.href">{{ seg.text }}</a>
          }
        }
        @default {
          {{ seg.text }}
        }
      }
    }
  `,
})
export class InlineText {
  readonly text = input.required<string>();
  protected readonly segments = computed(() => parseInline(this.text()));
}
