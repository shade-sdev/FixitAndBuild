import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';

import { ConsentService } from '../../../../core/services/consent.service';
import { Icon } from '../../../../shared/components/icon/icon';

/**
 * GDPR cookie banner. "Reject all" and "Accept all" get equal visual weight; "Customize" expands
 * per-category toggles in place.
 */
@Component({
  selector: 'app-cookie-banner',
  imports: [RouterLink, Icon],
  templateUrl: './cookie-banner.html',
})
export class CookieBanner {
  protected readonly consent = inject(ConsentService);
  protected readonly customizing = signal(false);
  protected readonly analytics = signal(true);
  protected readonly advertising = signal(false);

  protected saveChoices(): void {
    this.consent.save({ analytics: this.analytics(), advertising: this.advertising() });
    this.customizing.set(false);
  }
}
