import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { AnalyticsService } from '../../../core/services/analytics.service';
import { CookieBanner } from './cookie-banner/cookie-banner';
import { SiteFooter } from './site-footer/site-footer';
import { SiteHeader } from './site-header/site-header';

@Component({
  selector: 'app-public-layout',
  imports: [RouterOutlet, SiteHeader, SiteFooter, CookieBanner],
  template: `
    <a href="#main" class="sr-only z-50 rounded-full bg-primary px-4 py-2 text-on-primary focus:not-sr-only focus:fixed focus:top-3 focus:left-3">
      Skip to content
    </a>
    <app-site-header />
    <main id="main" tabindex="-1" class="flex-1 outline-none">
      <router-outlet />
    </main>
    <app-site-footer />
    <app-cookie-banner />
  `,
  host: { class: 'flex min-h-dvh flex-col' },
})
export class PublicLayout {
  /** Starts analytics once the reader allows it (public pages only, never the backoffice). */
  private readonly analytics = inject(AnalyticsService);
}
