import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface Crumb {
  label: string;
  /** Omit for the current page. */
  link?: string;
}

/** Breadcrumb trail. The matching BreadcrumbList JSON-LD is built by the page (see structured-data.ts). */
@Component({
  selector: 'app-breadcrumbs',
  imports: [RouterLink],
  template: `
    <nav aria-label="Breadcrumb">
      <ol class="flex flex-wrap items-center gap-gutter-xs text-body-sm text-on-surface-variant">
        @for (crumb of crumbs(); track crumb.label; let last = $last) {
          <li class="flex items-center gap-gutter-xs">
            @if (crumb.link && !last) {
              <a [routerLink]="crumb.link" class="hover:text-primary">{{ crumb.label }}</a>
              <span aria-hidden="true">›</span>
            } @else {
              <span aria-current="page" class="line-clamp-1 text-on-surface">{{ crumb.label }}</span>
            }
          </li>
        }
      </ol>
    </nav>
  `,
})
export class Breadcrumbs {
  readonly crumbs = input.required<Crumb[]>();
}
