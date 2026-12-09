import { Component, computed, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { BlogApi } from '../../../core/services/blog-api.service';
import { SiteSettingsService } from '../../../core/services/site-settings.service';
import { AdSlot } from '../../../shared/components/ad-slot/ad-slot';
import { NewsletterForm } from '../../../shared/components/newsletter-form/newsletter-form';

/** Right-hand 300px rail: ads, popular posts, newsletter, categories and tags. */
@Component({
  selector: 'app-sidebar',
  imports: [RouterLink, AdSlot, NewsletterForm],
  templateUrl: './sidebar.html',
  host: { class: 'flex flex-col items-center gap-gutter-lg self-stretch lg:items-end' },
})
export class Sidebar {
  private readonly api = inject(BlogApi);

  /** Heading for the popular list, e.g. "Popular in DIY & Repairs". */
  readonly popularTitle = input('Popular this week');
  readonly showCategories = input(true);
  readonly showTags = input(true);
  /** False on posts that turned ads off. */
  readonly showAds = input(true);
  /** The 300×600 ad follows the reader; off when the page pins something else (article table of contents). */
  readonly stickyAd = input(true);

  protected readonly data = toSignal(this.api.sidebar());
  private readonly site = inject(SiteSettingsService).settings;
  protected readonly newsletterName = computed(() => this.site().newsletterName);
}
