import { Component, input } from '@angular/core';

import { Icon } from '../../../shared/components/icon/icon';

/** Logo tile + wordmark. */
@Component({
  selector: 'app-brand-mark',
  imports: [Icon],
  template: `
    <span
      class="inline-flex items-center justify-center rounded-md bg-primary text-on-primary"
      [class]="size() === 'lg' ? 'size-9' : 'size-8'"
    >
      <app-icon name="hammer" [class]="size() === 'lg' ? 'size-5' : 'size-4'" />
    </span>
    <span class="font-headline text-headline-sm whitespace-nowrap">Fix It &amp; Build</span>
  `,
  host: { class: 'inline-flex items-center gap-gutter-sm' },
})
export class BrandMark {
  readonly size = input<'md' | 'lg'>('lg');
}
