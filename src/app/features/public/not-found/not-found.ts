import { Component, RESPONSE_INIT, inject } from '@angular/core';

import { RouterLink } from '@angular/router';

import { PageStatus } from '../../../core/services/page-status.service';
import { SeoService } from '../../../core/services/seo.service';
import { Icon } from '../../../shared/components/icon/icon';

/**
 * 404 page. Also rendered by pages whose post/category/tag doesn't exist, and — as a 503 — when
 * their data couldn't load. Sends the real status code on the server.
 */
@Component({
  selector: 'app-not-found',
  imports: [RouterLink, Icon],
  template: `
    <section class="page-container flex flex-col items-center gap-gutter-lg py-section text-center">
      <span class="inline-flex size-20 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
        <app-icon name="wrench" class="size-10" />
      </span>
      @if (unavailable) {
        <p class="font-mono text-mono-sm text-primary">Error 503</p>
        <h1 class="max-w-2xl font-headline text-display-lg-mobile text-balance lg:text-display-lg">We're tightening a few bolts</h1>
        <p class="max-w-prose text-body-lg text-on-surface-variant">
          This page couldn't load just now. Please try again in a minute.
        </p>
        <a routerLink="/" class="btn-primary">Try the home page</a>
      } @else {
        <p class="font-mono text-mono-sm text-primary">Error 404</p>
        <h1 class="max-w-2xl font-headline text-display-lg-mobile text-balance lg:text-display-lg">This page needs a repair we can't do</h1>
        <p class="max-w-prose text-body-lg text-on-surface-variant">
          The link may be broken or the page may have moved. Try the home page or one of our categories.
        </p>
        <a routerLink="/" class="btn-primary">Back to the home page</a>
      }
    </section>
  `,
})
export class NotFound {
  protected readonly unavailable = inject(PageStatus).unavailable();

  constructor() {
    const response = inject(RESPONSE_INIT, { optional: true });
    if (response) response.status = this.unavailable ? 503 : 404;
    inject(SeoService).set({
      title: this.unavailable ? 'Temporarily unavailable' : 'Page not found',
      path: this.unavailable ? '/' : '/404',
      noindex: true,
    });
  }
}
