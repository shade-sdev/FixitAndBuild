import { DatePipe, NgOptimizedImage, isPlatformBrowser } from '@angular/common';
import { Component, PLATFORM_ID, computed, effect, inject, input, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';

import { stripInline } from '../../../core/content/inline-markdown';
import { tableOfContents, withHeadingIds } from '../../../core/content/post-layout';
import { articleLd, breadcrumbLd, organizationLd } from '../../../core/content/structured-data';
import { ArticleData } from '../../../core/models/api';
import { BlogApi } from '../../../core/services/blog-api.service';
import { AdsService } from '../../../core/services/ads.service';
import { SeoService } from '../../../core/services/seo.service';
import { AdSlot } from '../../../shared/components/ad-slot/ad-slot';
import { Breadcrumbs, Crumb } from '../../../shared/components/breadcrumbs/breadcrumbs';
import { CategoryChip } from '../../../shared/components/category-chip/category-chip';
import { Icon } from '../../../shared/components/icon/icon';
import { PostCard } from '../../../shared/components/post-card/post-card';
import { ShareButtons } from '../../../shared/components/share-buttons/share-buttons';
import { ReadTimePipe } from '../../../shared/pipes/read-time.pipe';
import { NotFound } from '../not-found/not-found';
import { Sidebar } from '../sidebar/sidebar';
import { HelpfulVote } from './helpful-vote';
import { PostBody } from './post-body/post-body';
import { ReadingProgress } from './reading-progress';
import { TableOfContents } from './table-of-contents/table-of-contents';
import { ObjectPositionPipe } from '../../../shared/pipes/object-position.pipe';

@Component({
  selector: 'app-article',
  imports: [ObjectPositionPipe, 
    NgOptimizedImage,
    RouterLink,
    DatePipe,
    ReadTimePipe,
    AdSlot,
    Breadcrumbs,
    CategoryChip,
    Icon,
    PostCard,
    ShareButtons,
    NotFound,
    Sidebar,
    HelpfulVote,
    PostBody,
    ReadingProgress,
    TableOfContents,
  ],
  templateUrl: './article.html',
})
export class Article {
  private readonly seo = inject(SeoService);
  private readonly ads = inject(AdsService);
  private readonly api = inject(BlogApi);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  /** From the route resolver; null when the slug doesn't exist. */
  readonly data = input.required<ArticleData | null>();

  protected readonly blocks = computed(() => withHeadingIds(this.data()?.post.blocks ?? []));
  protected readonly toc = computed(() => tableOfContents(this.blocks()));
  protected readonly url = computed(() => this.seo.absolute(`/posts/${this.data()?.post.slug ?? ''}`));
  protected readonly shareImage = computed(() => {
    const post = this.data()?.post;
    return post ? this.seo.absolute(post.seo?.ogImage ?? post.hero.src) : '';
  });
  protected readonly crumbs = computed<Crumb[]>(() => {
    const post = this.data()?.post;
    if (!post) return [];
    return [
      { label: 'Home', link: '/' },
      { label: post.category.name, link: `/category/${post.category.slug}` },
      { label: post.title },
    ];
  });

  constructor() {
    // Count one read per post opened in a browser (server renders and crawlers don't count).
    effect(() => {
      const slug = this.data()?.post.slug;
      if (slug && this.browser) untracked(() => this.api.view(slug).subscribe({ error: () => undefined }));
    });

    effect(() => {
      const data = this.data();
      if (!data) return; // NotFound sets its own tags.
      const { post } = data;
      untracked(() => this.ads.category.set(post.category.slug)); // targeted campaigns
      const abs = (p: string) => this.seo.absolute(p);
      const path = `/posts/${post.slug}`;
      this.seo.set({
        title: post.seo?.title ?? post.title,
        description: post.seo?.description ?? stripInline(post.excerpt),
        path,
        type: 'article',
        image: {
          src: post.seo?.ogImage ?? post.hero.src,
          alt: post.hero.alt,
          width: post.hero.width,
          height: post.hero.height,
        },
        article: {
          publishedTime: post.publishedAt,
          modifiedTime: post.updatedAt,
          section: post.category.name,
          tags: post.tags.map((t) => t.name),
          author: post.author.name,
        },
        jsonLd: [organizationLd(abs, this.seo.site()), ...articleLd(abs, post), breadcrumbLd(abs, this.crumbs(), path)],
      });
    });
  }
}
