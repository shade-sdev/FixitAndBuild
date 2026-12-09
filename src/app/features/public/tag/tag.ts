import { Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import { breadcrumbLd, itemListLd } from '../../../core/content/structured-data';
import { TagData } from '../../../core/models/api';
import { SeoService } from '../../../core/services/seo.service';
import { AdSlot } from '../../../shared/components/ad-slot/ad-slot';
import { Breadcrumbs, Crumb } from '../../../shared/components/breadcrumbs/breadcrumbs';
import { Icon } from '../../../shared/components/icon/icon';
import { Pager } from '../../../shared/components/pager/pager';
import { PostCard } from '../../../shared/components/post-card/post-card';
import { NotFound } from '../not-found/not-found';
import { Sidebar } from '../sidebar/sidebar';

/** Tag archive: list layout with an in-feed ad every 5 posts. */
@Component({
  selector: 'app-tag-page',
  imports: [RouterLink, AdSlot, Breadcrumbs, Icon, Pager, PostCard, NotFound, Sidebar],
  templateUrl: './tag.html',
})
export class TagPage {
  private readonly seo = inject(SeoService);

  readonly data = input.required<TagData | null>();

  protected readonly crumbs = computed<Crumb[]>(() => [{ label: 'Home', link: '/' }, { label: `#${this.data()?.tag.name ?? ''}` }]);

  constructor() {
    effect(() => {
      const data = this.data();
      if (!data) return;
      const { tag, posts } = data;
      const base = `/tag/${tag.slug}`;
      const abs = (p: string) => this.seo.absolute(p);
      const path = posts.page > 1 ? `${base}?page=${posts.page}` : base;
      this.seo.set({
        title: `${tag.name} guides and articles`,
        description: `Every Fix It & Build article about ${tag.name.toLowerCase()}: repairs, reviews and how-tos.`,
        path,
        // Thin tag pages (one post) stay out of the index to avoid duplicate-content signals.
        noindex: posts.total < 2,
        prev: posts.page > 2 ? `${base}?page=${posts.page - 1}` : posts.page === 2 ? base : null,
        next: posts.page < posts.pageCount ? `${base}?page=${posts.page + 1}` : null,
        jsonLd: [breadcrumbLd(abs, this.crumbs(), path), itemListLd(abs, posts.items)],
      });
    });
  }
}
