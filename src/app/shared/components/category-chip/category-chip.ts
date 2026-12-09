import { Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { Category, CategoryTone } from '../../../core/models/content';

const TONES: Record<CategoryTone, string> = {
  diy: 'bg-cat-diy-bg text-cat-diy-text',
  home: 'bg-cat-home-bg text-cat-home-text',
  tech: 'bg-cat-tech-bg text-cat-tech-text',
  tools: 'bg-cat-tools-bg text-cat-tools-text',
  build: 'bg-cat-build-bg text-cat-build-text',
  guides: 'bg-cat-guides-bg text-cat-guides-text',
};

/** Uppercase category pill. Links to the category unless `link` is false (e.g. inside a card link). */
@Component({
  selector: 'app-category-chip',
  imports: [RouterLink],
  template: `
    @if (link()) {
      <a [routerLink]="['/category', category().slug]" [class]="classes()">{{ category().name }}</a>
    } @else {
      <span [class]="classes()">{{ category().name }}</span>
    }
  `,
  host: { class: 'inline-flex self-start' },
})
export class CategoryChip {
  readonly category = input.required<Category>();
  readonly link = input(true);
  readonly size = input<'sm' | 'md'>('sm');

  protected readonly classes = computed(
    () =>
      `inline-flex items-center rounded-full label-caps ${TONES[this.category().tone]} ` +
      (this.size() === 'md' ? 'px-3 py-1' : 'px-2.5 py-0.5'),
  );
}
