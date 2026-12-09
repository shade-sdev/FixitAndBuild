import { DatePipe, NgOptimizedImage } from '@angular/common';
import { Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { itemListLd, organizationLd, websiteLd } from '../../../core/content/structured-data';
import { HomeData } from '../../../core/models/api';
import { SeoService } from '../../../core/services/seo.service';
import { AdSlot } from '../../../shared/components/ad-slot/ad-slot';
import { CategoryChip } from '../../../shared/components/category-chip/category-chip';
import { Icon } from '../../../shared/components/icon/icon';
import { NewsletterForm } from '../../../shared/components/newsletter-form/newsletter-form';
import { Pager } from '../../../shared/components/pager/pager';
import { PostCard } from '../../../shared/components/post-card/post-card';
import { ReadTimePipe } from '../../../shared/pipes/read-time.pipe';
import { NotFound } from '../not-found/not-found';
import { Sidebar } from '../sidebar/sidebar';
import { ObjectPositionPipe } from '../../../shared/pipes/object-position.pipe';

@Component({
  selector: 'app-home',
  imports: [ObjectPositionPipe, 
    NgOptimizedImage,
    RouterLink,
    DatePipe,
    ReadTimePipe,
    AdSlot,
    CategoryChip,
    Icon,
    NewsletterForm,
    Pager,
    PostCard,
    Sidebar,
    NotFound,
  ],
  templateUrl: './home.html',
})
export class Home {
  private readonly seo = inject(SeoService);

  /** From the route resolver. */
  readonly data = input.required<HomeData | null>();

  protected readonly site = this.seo.site;
  protected readonly firstPage = computed(() => (this.data()?.latest.page ?? 1) === 1);

  constructor() {
    effect(() => {
      const data = this.data();
      if (!data) return; // The not-found view sets its own tags.
      const { latest } = data;
      const abs = (p: string) => this.seo.absolute(p);
      this.seo.set({
        title: latest.page > 1 ? `Latest posts — page ${latest.page}` : undefined,
        path: latest.page > 1 ? `/?page=${latest.page}` : '/',
        prev: latest.page > 2 ? `/?page=${latest.page - 1}` : latest.page === 2 ? '/' : null,
        next: latest.page < latest.pageCount ? `/?page=${latest.page + 1}` : null,
        jsonLd: [organizationLd(abs, this.seo.site()), websiteLd(abs, this.seo.site()), itemListLd(abs, latest.items)],
      });
    });
  }
}
