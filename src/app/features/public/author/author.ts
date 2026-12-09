import { DecimalPipe, NgOptimizedImage } from '@angular/common';
import { Component, computed, effect, inject, input } from '@angular/core';

import { breadcrumbLd, itemListLd } from '../../../core/content/structured-data';
import { AuthorData } from '../../../core/models/api';
import { Author } from '../../../core/models/content';
import { SeoService } from '../../../core/services/seo.service';
import { Breadcrumbs, Crumb } from '../../../shared/components/breadcrumbs/breadcrumbs';
import { Icon } from '../../../shared/components/icon/icon';
import { IconName } from '../../../shared/components/icon/icons';
import { Pager } from '../../../shared/components/pager/pager';
import { PostCard } from '../../../shared/components/post-card/post-card';
import { NotFound } from '../not-found/not-found';
import { Sidebar } from '../sidebar/sidebar';

type Network = keyof NonNullable<Author['social']>;

const NETWORKS: Record<Network, { icon: IconName; label: string }> = {
  website: { icon: 'link', label: 'Website' },
  x: { icon: 'x-brand', label: 'X' },
  facebook: { icon: 'facebook', label: 'Facebook' },
  instagram: { icon: 'instagram', label: 'Instagram' },
  linkedin: { icon: 'linkedin', label: 'LinkedIn' },
  youtube: { icon: 'youtube', label: 'YouTube' },
};

/** Author profile: bio, social links, stats and their posts. */
@Component({
  selector: 'app-author-page',
  imports: [NgOptimizedImage, DecimalPipe, Breadcrumbs, Icon, Pager, PostCard, NotFound, Sidebar],
  templateUrl: './author.html',
})
export class AuthorPage {
  private readonly seo = inject(SeoService);

  readonly data = input.required<AuthorData | null>();

  protected readonly crumbs = computed<Crumb[]>(() => [{ label: 'Home', link: '/' }, { label: this.data()?.author.name ?? '' }]);
  protected readonly links = computed(() => {
    const social = this.data()?.author.social ?? {};
    return (Object.keys(NETWORKS) as Network[])
      .filter((n) => !!social[n])
      .map((n) => ({ url: social[n]!, ...NETWORKS[n] }));
  });

  constructor() {
    effect(() => {
      const data = this.data();
      if (!data) return;
      const { author, posts } = data;
      const base = `/author/${author.slug}`;
      const path = posts.page > 1 ? `${base}?page=${posts.page}` : base;
      const abs = (p: string) => this.seo.absolute(p);
      this.seo.set({
        title: `${author.name}, ${author.role}`,
        description: author.bio,
        path,
        image: author.avatar.src ? { src: author.avatar.src, alt: author.name } : null,
        prev: posts.page > 2 ? `${base}?page=${posts.page - 1}` : posts.page === 2 ? base : null,
        next: posts.page < posts.pageCount ? `${base}?page=${posts.page + 1}` : null,
        jsonLd: [
          {
            '@type': 'ProfilePage',
            '@id': abs(base),
            url: abs(base),
            mainEntity: {
              '@type': 'Person',
              name: author.name,
              jobTitle: author.role,
              description: author.bio,
              image: author.avatar.src ? abs(author.avatar.src) : undefined,
              sameAs: this.links().map((l) => l.url),
            },
          },
          breadcrumbLd(abs, this.crumbs(), path),
          itemListLd(abs, posts.items),
        ],
      });
    });
  }
}
