import { DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input } from '@angular/core';

import { tableOfContents, withHeadingIds } from '../../../core/content/post-layout';
import { breadcrumbLd, organizationLd } from '../../../core/content/structured-data';
import { InfoPage } from '../../../core/models/api';
import { PostAds } from '../../../core/models/content';
import { SeoService } from '../../../core/services/seo.service';
import { Breadcrumbs, Crumb } from '../../../shared/components/breadcrumbs/breadcrumbs';
import { ContactForm } from '../../../shared/components/contact-form/contact-form';
import { PostBody } from '../article/post-body/post-body';
import { TableOfContents } from '../article/table-of-contents/table-of-contents';
import { NotFound } from '../not-found/not-found';

export type InfoLayout = 'default' | 'legal' | 'contact' | 'advertise';

/** Editable information pages (Supabase `pages`): about, contact, advertise and the legal pages. */
@Component({
  selector: 'app-info-page',
  imports: [DatePipe, Breadcrumbs, ContactForm, PostBody, TableOfContents, NotFound],
  templateUrl: './info-page.html',
})
export class InfoPageView {
  private readonly seo = inject(SeoService);

  /** From the route resolver; null when the page is missing or unpublished. */
  readonly page = input.required<InfoPage | null>();
  /** From the route data. */
  readonly layout = input<InfoLayout>('default');

  protected readonly noAds: PostAds = { disabled: true };
  protected readonly blocks = computed(() => withHeadingIds(this.page()?.blocks ?? []));
  protected readonly toc = computed(() => tableOfContents(this.blocks()));
  protected readonly crumbs = computed<Crumb[]>(() => [{ label: 'Home', link: '/' }, { label: this.page()?.title ?? '' }]);

  constructor() {
    effect(() => {
      const page = this.page();
      if (!page) return;
      const path = `/${page.slug}`;
      const abs = (p: string) => this.seo.absolute(p);
      this.seo.set({
        title: page.title,
        description: page.description || page.intro,
        path,
        jsonLd: [organizationLd(abs, this.seo.site()), breadcrumbLd(abs, this.crumbs(), path)],
      });
    });
  }
}
