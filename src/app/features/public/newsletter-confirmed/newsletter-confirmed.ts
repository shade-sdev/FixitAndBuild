import { Component, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { BlogApi } from '../../../core/services/blog-api.service';
import { SeoService } from '../../../core/services/seo.service';
import { SiteSettingsService } from '../../../core/services/site-settings.service';
import { Icon } from '../../../shared/components/icon/icon';
import { PostCard } from '../../../shared/components/post-card/post-card';

/** Shown after a newsletter signup, with three reader favourites to start on. */
@Component({
  selector: 'app-newsletter-confirmed',
  imports: [RouterLink, Icon, PostCard],
  templateUrl: './newsletter-confirmed.html',
})
export class NewsletterConfirmed {
  protected readonly newsletterName = inject(SiteSettingsService).settings().newsletterName;
  protected readonly sidebar = toSignal(inject(BlogApi).sidebar());

  constructor() {
    const seo = inject(SeoService);
    effect(() => seo.set({ title: `You're on the ${this.newsletterName} list`, path: '/newsletter/confirmed', noindex: true }));
  }
}
