import { Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { BlogApi } from '../../../../core/services/blog-api.service';
import { ConsentService } from '../../../../core/services/consent.service';
import { SiteSettingsService } from '../../../../core/services/site-settings.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { NewsletterForm } from '../../../../shared/components/newsletter-form/newsletter-form';
import { BrandMark } from '../brand-mark';

@Component({
  selector: 'app-site-footer',
  imports: [RouterLink, Icon, NewsletterForm, BrandMark],
  templateUrl: './site-footer.html',
  host: { class: 'mt-section block border-t border-outline-variant bg-surface-container-low', role: 'contentinfo' },
})
export class SiteFooter {
  protected readonly consent = inject(ConsentService);
  protected readonly categories = toSignal(inject(BlogApi).categories(), { initialValue: [] });
  private readonly siteSettings = inject(SiteSettingsService);
  protected readonly site = this.siteSettings.settings;
  protected readonly social = this.siteSettings.social;
  protected readonly year = new Date().getFullYear();

  protected readonly pages = [
    { label: 'About', link: '/about' },
    { label: 'Contact', link: '/contact' },
    { label: 'Advertise with us', link: '/advertise' },
    { label: 'Privacy', link: '/privacy' },
    { label: 'Terms', link: '/terms' },
    { label: 'Cookie policy', link: '/cookies' },
  ];
}
