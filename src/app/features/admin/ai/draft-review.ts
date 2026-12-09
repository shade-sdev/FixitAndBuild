import { DOCUMENT } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { withHeadingIds } from '../../../core/content/post-layout';
import { publishProblems } from '../../../core/content/post-rules';
import { emptyAdminPost } from '../../../core/models/admin';
import { Block, ImageRef, PostSeo } from '../../../core/models/content';
import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { StaffAuth } from '../../../core/services/staff-auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { Icon } from '../../../shared/components/icon/icon';
import { ObjectPositionPipe } from '../../../shared/pipes/object-position.pipe';
import { PostBody } from '../../public/article/post-body/post-body';

/** A post an AI wrote, with real images in place. */
export interface ImportDraft {
  title: string;
  subtitle: string;
  excerpt: string;
  category: string;
  tags: string[];
  seo: PostSeo;
  hero: ImageRef | null;
  blocks: Block[];
}

/** Last step of AI Writer: check, preview, and save as a draft in the editor. */
@Component({
  selector: 'app-draft-review',
  imports: [Icon, PostBody, ObjectPositionPipe],
  templateUrl: './draft-review.html',
})
export class DraftReview {
  private readonly api = inject(AdminApi);
  private readonly auth = inject(StaffAuth);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly document = inject(DOCUMENT);

  readonly draft = input.required<ImportDraft>();
  /** Prefix for element ids (two reviews never share a page, but ids stay readable). */
  readonly idPrefix = input('review');

  protected readonly categories = rxResource({ stream: () => this.api.categories() });
  protected readonly authors = rxResource({ stream: () => this.api.authors() });
  protected readonly editorial = computed(() => this.auth.can('posts.editAny'));

  /** The AI's category when it exists; otherwise the person picks one. */
  protected readonly category = linkedSignal(() => {
    const wanted = this.draft().category;
    return this.categories.value()?.some((c) => c.slug === wanted) ? wanted : '';
  });
  protected readonly categoryUnknown = computed(() => {
    const wanted = this.draft().category;
    return (
      !!wanted &&
      !!this.categories.value() &&
      !this.category() &&
      !this.categories.value()!.some((c) => c.slug === wanted)
    );
  });
  protected readonly author = linkedSignal(() => this.auth.user()?.authorSlug ?? '');
  protected readonly preview = signal(false);
  protected readonly saving = signal(false);
  protected readonly tried = signal(false);

  protected readonly previewBlocks = computed(() => withHeadingIds(this.draft().blocks));
  protected readonly categoryName = computed(
    () => this.categories.value()?.find((c) => c.slug === this.category())?.name ?? '',
  );

  /** Still needed before publishing (shown as a to-do list; the draft can be made anyway). */
  protected readonly todo = computed(() => {
    const d = this.draft();
    return publishProblems({
      title: d.title,
      slug: 'x',
      excerpt: d.excerpt,
      categorySlug: this.category(),
      hero: d.hero,
      blocks: d.blocks,
    });
  });
  protected readonly missing = computed(() => {
    const out: string[] = [];
    if (!this.category()) out.push('category');
    if (!this.author()) out.push('author');
    return out;
  });

  protected value(event: Event): string {
    return (event.target as HTMLSelectElement).value;
  }

  protected async create(): Promise<void> {
    this.tried.set(true);
    if (this.missing().length) {
      this.document.getElementById(`${this.idPrefix()}-${this.missing()[0]}`)?.focus();
      return;
    }
    const d = this.draft();
    this.saving.set(true);
    try {
      const saved = await firstValueFrom(
        this.api.savePost({
          ...emptyAdminPost(),
          title: d.title,
          subtitle: d.subtitle,
          excerpt: d.excerpt,
          categorySlug: this.category(),
          authorSlug: this.author(),
          tags: d.tags,
          seo: d.seo,
          hero: d.hero,
          blocks: d.blocks,
        }),
      );
      this.toast.show('Draft created. Check it over, then publish from the editor.', 'success');
      await this.router.navigate(['/admin/posts', saved.id]);
    } catch (err) {
      this.toast.show(adminError(err, 'The draft couldn’t be created.'), 'error');
    } finally {
      this.saving.set(false);
    }
  }
}
