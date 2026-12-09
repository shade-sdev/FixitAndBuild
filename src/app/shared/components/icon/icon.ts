import { Component, computed, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

import { ICONS, IconName } from './icons';

const cache = new Map<IconName, string>();

function svgMarkup(name: IconName): string {
  let markup = cache.get(name);
  if (!markup) {
    const def: { body: string; filled?: boolean } = ICONS[name];
    const paint = def.filled
      ? 'fill="currentColor" stroke="none"'
      : 'fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"';
    markup = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="100%" height="100%" ${paint} focusable="false">${def.body}</svg>`;
    cache.set(name, markup);
  }
  return markup;
}

/**
 * Inline SVG icon. Size it with a class on the host, e.g. `<app-icon name="search" class="size-5" />`.
 * Decorative by default; pass `label` when the icon is the only content that carries meaning.
 */
@Component({
  selector: 'app-icon',
  template: '',
  host: {
    class: 'inline-flex shrink-0',
    '[innerHTML]': 'svg()',
    '[attr.aria-hidden]': 'label() ? null : "true"',
    '[attr.role]': 'label() ? "img" : null',
    '[attr.aria-label]': 'label() || null',
  },
})
export class Icon {
  private readonly sanitizer = inject(DomSanitizer);

  readonly name = input.required<IconName>();
  readonly label = input<string>();

  // Markup comes only from the constant ICONS table above, never from content.
  protected readonly svg = computed<SafeHtml>(() =>
    this.sanitizer.bypassSecurityTrustHtml(svgMarkup(this.name())),
  );
}
