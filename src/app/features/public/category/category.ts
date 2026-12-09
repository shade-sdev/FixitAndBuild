import { NgOptimizedImage } from '@angular/common';
import { Component, computed, effect, inject, input, untracked } from '@angular/core';

import { breadcrumbLd, itemListLd } from '../../../core/content/structured-data';
import { CategoryData } from '../../../core/models/api';
import { AdsService } from '../../../core/services/ads.service';
import { SeoService } from '../../../core/services/seo.service';
import { AdSlot } from '../../../shared/components/ad-slot/ad-slot';
import { Breadcrumbs, Crumb } from '../../../shared/components/breadcrumbs/breadcrumbs';
import { Pager } from '../../../shared/components/pager/pager';
import { PostCard } from '../../../shared/components/post-card/post-card';
import { NotFound } from '../not-found/not-found';
import { Sidebar } from '../sidebar/sidebar';
import { ObjectPositionPipe } from '../../../shared/pipes/object-position.pipe';

@Component({
  selector: 'app-category-page',
  imports: [ObjectPositionPipe, NgOptimizedImage, AdSlot, Breadcrumbs, Pager, PostCard, NotFound, Sidebar],
  templateUrl: './category.html',
})
export class CategoryPage {
  private readonly seo = inject(SeoService);
  private readonly ads = inject(AdsService);

  readonly data = input.required<CategoryData | null>();

  /** First post on page 1 gets the wide featured card. */
  protected readonly lead = computed(() => (this.data()?.posts.page === 1 ? (this.data()?.posts.items[0] ?? null) : null));
  protected readonly rest = computed(() => {
    const items = this.data()?.posts.items ?? [];
    return this.lead() ? items.slice(1) : items;
  });
  /** Grid split around the in-feed ad (after the 6th card). */
  protected readonly beforeAd = computed(() => this.rest().slice(0, 6));
  protected readonly afterAd = computed(() => this.rest().slice(6));

  protected readonly crumbs = computed<Crumb[]>(() => [
    { label: 'Home', link: '/' },
    { label: this.data()?.category.name ?? '' },
  ]);

  constructor() {
    effect(() => {
      const data = this.data();
      if (!data) return;
      const { category, posts } = data;
      untracked(() => this.ads.category.set(category.slug)); // targeted campaigns
      const base = `/category/${category.slug}`;
      const abs = (p: string) => this.seo.absolute(p);
      const path = posts.page > 1 ? `${base}?page=${posts.page}` : base;
      this.seo.set({
        title: posts.page > 1 ? `${category.name} — page ${posts.page}` : category.name,
        description: category.description,
        path,
        image: category.cover ?? null,
        prev: posts.page > 2 ? `${base}?page=${posts.page - 1}` : posts.page === 2 ? base : null,
        next: posts.page < posts.pageCount ? `${base}?page=${posts.page + 1}` : null,
        jsonLd: [breadcrumbLd(abs, this.crumbs(), path), itemListLd(abs, posts.items)],
      });
    });
  }
}
