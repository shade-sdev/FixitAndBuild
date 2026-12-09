import { Component, computed, input } from '@angular/core';

import { CalloutBlock as CalloutBlockData, CalloutVariant } from '../../../../core/models/content';
import { Icon } from '../../../../shared/components/icon/icon';
import { IconName } from '../../../../shared/components/icon/icons';
import { InlineText } from '../../../../shared/components/inline-text/inline-text';

const VARIANTS: Record<CalloutVariant, { icon: IconName; label: string; classes: string }> = {
  tip: { icon: 'lightbulb', label: 'Tip', classes: 'border-success/30 bg-cat-home-bg text-cat-home-text' },
  warning: { icon: 'triangle-alert', label: 'Warning', classes: 'border-warning/30 bg-cat-diy-bg text-cat-diy-text' },
  danger: { icon: 'octagon-alert', label: 'Danger', classes: 'border-error/30 bg-cat-build-bg text-cat-build-text' },
  note: { icon: 'info', label: 'Note', classes: 'border-outline-variant bg-cat-tech-bg text-cat-tech-text' },
};

@Component({
  selector: 'app-callout-block',
  imports: [Icon, InlineText],
  template: `
    <aside class="flex items-start gap-gutter-sm rounded-lg border p-gutter-md text-body-lg [&_a]:text-current [&_code]:bg-black/5" [class]="variant().classes" [attr.aria-label]="variant().label">
      <app-icon [name]="variant().icon" class="mt-1 size-5" />
      <p>
        <strong>{{ block().title ?? variant().label }}:</strong>
        <app-inline-text [text]="block().text" />
      </p>
    </aside>
  `,
})
export class CalloutBlock {
  readonly block = input.required<CalloutBlockData>();
  protected readonly variant = computed(() => VARIANTS[this.block().variant]);
}
