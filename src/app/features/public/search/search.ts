import { Component, ElementRef, effect, inject, input, linkedSignal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormField, FormRoot, form, required } from '@angular/forms/signals';
import { Router, RouterLink } from '@angular/router';

import { SearchData } from '../../../core/models/api';
import { BlogApi } from '../../../core/services/blog-api.service';
import { SeoService } from '../../../core/services/seo.service';
import { Icon } from '../../../shared/components/icon/icon';
import { Pager } from '../../../shared/components/pager/pager';
import { PostCard } from '../../../shared/components/post-card/post-card';
import { Sidebar } from '../sidebar/sidebar';

/** Full-text search across posts, with category filters. Results pages are never indexed. */
@Component({
  selector: 'app-search-page',
  imports: [RouterLink, FormRoot, FormField, Icon, Pager, PostCard, Sidebar],
  templateUrl: './search.html',
})
export class SearchPage {
  private readonly router = inject(Router);
  private readonly seo = inject(SeoService);
  private readonly api = inject(BlogApi);

  /** From the route resolver; null before anything was searched. */
  readonly data = input.required<SearchData | null>();

  protected readonly categories = toSignal(this.api.categories(), { initialValue: [] });
  protected readonly popular = toSignal(this.api.sidebar());
  private readonly input = viewChild<ElementRef<HTMLInputElement>>('queryInput');

  protected readonly model = linkedSignal(() => ({ q: this.data()?.query ?? '' }));
  protected readonly searchForm = form(
    this.model,
    (path) => required(path.q, { message: 'Type what you are looking for.' }),
    {
      submission: {
        action: async () => {
          const category = this.data()?.category ?? null;
          await this.router.navigate(['/search'], { queryParams: { q: this.model().q.trim(), category } });
          return undefined;
        },
      },
    },
  );

  constructor() {
    effect(() => {
      const data = this.data();
      this.seo.set({
        title: data ? `Search results for “${data.query}”` : 'Search',
        path: '/search',
        noindex: true,
      });
    });
    // Ready to type straight away when arriving from the header's search button.
    effect(() => {
      if (!this.data()) this.input()?.nativeElement.focus();
    });
  }
}
