import { DOCUMENT, DatePipe, DecimalPipe } from '@angular/common';
import { Component, Injector, afterNextRender, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AdminPostRow, BulkAction, PostListFilter, PostSort } from '../../../core/models/admin';
import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { StaffAuth } from '../../../core/services/staff-auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { Icon } from '../../../shared/components/icon/icon';
import { SeoScore, StatusBadge } from '../shared/status-badge';

const TABS: { value: PostListFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'published', label: 'Published' },
  { value: 'scheduled', label: 'Scheduled' },
  { value: 'draft', label: 'Drafts' },
  { value: 'review', label: 'Needs review' },
  { value: 'trash', label: 'Trash' },
];

const SORTS: { value: PostSort; label: string }[] = [
  { value: 'newest', label: 'Newest first' },
  { value: 'updated', label: 'Recently edited' },
  { value: 'views', label: 'Most viewed' },
  { value: 'seo', label: 'Lowest SEO score' },
];

/** Post list. Every filter lives in the URL, so a filtered view can be bookmarked or shared. */
@Component({
  selector: 'app-admin-post-list',
  imports: [RouterLink, DatePipe, DecimalPipe, Icon, StatusBadge, SeoScore],
  templateUrl: './post-list.html',
  host: { class: 'block' },
})
export class PostList {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly api = inject(AdminApi);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly auth = inject(StaffAuth);

  // Query parameters (bound by the router).
  readonly status = input<string>();
  readonly q = input<string>();
  readonly category = input<string>();
  readonly author = input<string>();
  readonly video = input<string>();
  readonly days = input<string>();
  readonly sort = input<string>();
  readonly page = input<string>();

  protected readonly tabs = TABS;
  protected readonly sorts = SORTS;

  protected readonly filter = computed<PostListFilter>(() => TABS.find((t) => t.value === this.status())?.value ?? 'all');
  protected readonly sortValue = computed<PostSort>(() => SORTS.find((s) => s.value === this.sort())?.value ?? 'newest');
  protected readonly pageNumber = computed(() => Math.max(1, Number(this.page()) || 1));
  protected readonly searchText = linkedSignal(() => this.q() ?? '');

  private readonly query = computed(() => ({
    status: this.filter(),
    q: this.q() ?? '',
    category: this.category() ?? '',
    author: this.author() ?? '',
    video: this.video() === '1',
    days: this.days() ?? '',
    sort: this.sortValue(),
    page: this.pageNumber(),
  }));

  protected readonly list = rxResource({ params: () => this.query(), stream: ({ params }) => this.api.posts(params) });
  protected readonly categories = rxResource({ stream: () => this.api.categories() });
  protected readonly authors = rxResource({ stream: () => this.api.authors() });
  protected readonly loadError = computed(() => (this.list.error() ? adminError(this.list.error()) : null));
  protected readonly rows = computed(() => this.list.value()?.items ?? []);

  // ── Selection & bulk actions ──
  protected readonly selected = linkedSignal<AdminPostRow[], Set<string>>({ source: this.rows, computation: () => new Set() });
  protected readonly allSelected = computed(() => this.rows().length > 0 && this.selected().size === this.rows().length);
  protected readonly bulkCategory = signal('');
  protected readonly busy = signal(false);
  protected readonly canPublish = computed(() => this.auth.can('posts.publish'));
  protected readonly canEditAny = computed(() => this.auth.can('posts.editAny'));
  protected readonly canDelete = computed(() => this.auth.can('posts.deleteAny'));

  protected toggle(id: string, on: boolean): void {
    this.selected.update((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected toggleAll(on: boolean): void {
    this.selected.set(on ? new Set(this.rows().map((r) => r.id)) : new Set());
  }

  protected async bulk(action: BulkAction, ids = [...this.selected()]): Promise<void> {
    if (!ids.length || this.busy()) return;
    if (action === 'delete' && !confirm(`Delete ${ids.length === 1 ? 'this post' : `${ids.length} posts`} permanently? This can’t be undone.`)) return;
    if (action === 'category' && !this.bulkCategory()) {
      this.toast.show('Choose a category first.', 'error');
      return;
    }
    this.busy.set(true);
    try {
      const r = await firstValueFrom(this.api.bulkPosts(ids, action, this.bulkCategory() || undefined));
      const verb = { publish: 'published', draft: 'moved to drafts', trash: 'moved to the trash', restore: 'restored', delete: 'deleted', category: 'recategorised' }[action];
      if (r.done) this.toast.show(`${r.done} ${r.done === 1 ? 'post' : 'posts'} ${verb}.`, 'success');
      if (r.skipped.length) {
        const first = r.skipped[0]!;
        this.toast.show(
          `${r.skipped.length} skipped. “${first.title}”: ${first.reason}${r.skipped.length > 1 ? ` (and ${r.skipped.length - 1} more)` : ''}`,
          'error',
        );
      }
      this.list.reload();
      // The rows and the bulk bar may vanish with focus in them; the toast announces the result.
      afterNextRender(() => this.document.getElementById('posts-title')?.focus(), { injector: this.injector });
    } catch (err) {
      this.toast.show(adminError(err), 'error');
    } finally {
      this.busy.set(false);
    }
  }

  // ── Filters (all navigate, so the URL is the state) ──
  protected setParam(key: string, value: string | null): void {
    void this.router.navigate([], { queryParams: { [key]: value || null, page: null }, queryParamsHandling: 'merge' });
  }

  protected search(event: Event): void {
    event.preventDefault();
    this.setParam('q', this.searchText().trim());
  }

  protected goToPage(page: number): void {
    void this.router.navigate([], { queryParams: { page: page > 1 ? page : null }, queryParamsHandling: 'merge' });
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }
}
