import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, linkedSignal, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FieldTree, FormField, FormRoot, form, pattern, required } from '@angular/forms/signals';
import { Observable, firstValueFrom } from 'rxjs';

import { SLUG_PATTERN } from '../../../core/content/post-rules';
import { slugify } from '../../../core/content/post-layout';
import { AdminCategory, AdminTag } from '../../../core/models/admin';
import { CategoryTone, ImageRef } from '../../../core/models/content';
import { AdminApi, CategoryInput, adminError } from '../../../core/services/admin-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { Icon } from '../../../shared/components/icon/icon';
import { ImageField } from '../post-editor/image-field';

interface CategoryModel {
  name: string;
  slug: string;
  description: string;
  tone: CategoryTone;
}

const TONES: { value: CategoryTone; label: string }[] = [
  { value: 'diy', label: 'DIY (amber)' },
  { value: 'home', label: 'Home (green)' },
  { value: 'tech', label: 'Tech (blue)' },
  { value: 'tools', label: 'Tools (slate)' },
  { value: 'build', label: 'Build (rust)' },
  { value: 'guides', label: 'Guides (violet)' },
];

@Component({
  selector: 'app-admin-taxonomy',
  imports: [FormRoot, FormField, Icon, ImageField],
  templateUrl: './taxonomy.html',
  host: { class: 'block' },
})
export class Taxonomy {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('formEl');

  protected readonly tones = TONES;

  // ── Categories ──
  private readonly loadedCategories = rxResource({ stream: () => this.api.categories() });
  /** Local copy, replaced by every server response (save, delete, reorder). */
  protected readonly categories = linkedSignal(() => this.loadedCategories.value() ?? []);
  protected readonly categoriesLoading = computed(() => this.loadedCategories.isLoading() && !this.loadedCategories.hasValue());
  protected readonly editing = signal<string | null>(null);
  protected readonly cover = signal<ImageRef | null | undefined>(null);
  protected readonly categoryError = signal<string | null>(null);
  private slugTouched = false;

  protected readonly model = signal<CategoryModel>({ name: '', slug: '', description: '', tone: 'diy' });
  protected readonly catForm = form(
    this.model,
    (path) => {
      required(path.name, { message: 'Enter a name.' });
      required(path.slug, { message: 'Enter a URL slug.' });
      pattern(path.slug, SLUG_PATTERN, { message: 'Use lowercase letters, numbers and hyphens.' });
    },
    {
      submission: {
        action: async () => {
          this.categoryError.set(null);
          const id = this.editing() || null;
          const input: CategoryInput = { ...this.model(), cover: this.cover() ?? null };
          try {
            this.categories.set(await firstValueFrom(this.api.saveCategory(id, input)));
            this.toast.show(id ? 'Category saved.' : 'Category added.', 'success');
            this.closeCategory();
          } catch (err) {
            this.categoryError.set(adminError(err, 'The category couldn’t be saved.'));
            this.focus('cat-error');
          }
          return undefined;
        },
      },
    },
  );

  // ── Tags ──
  private readonly loadedTags = rxResource({ stream: () => this.api.tags() });
  protected readonly tags = linkedSignal(() => this.loadedTags.value() ?? []);
  protected readonly tagsLoading = computed(() => this.loadedTags.isLoading() && !this.loadedTags.hasValue());
  protected readonly tagQuery = signal('');
  protected readonly visibleTags = computed(() => {
    const q = this.tagQuery().trim().toLowerCase();
    return q ? this.tags().filter((t) => t.name.toLowerCase().includes(q) || t.slug.includes(q)) : this.tags();
  });
  protected readonly selected = linkedSignal<AdminTag[], ReadonlySet<string>>({
    source: this.tags,
    computation: (tags, prev) => new Set([...(prev?.value ?? [])].filter((id) => tags.some((t) => t.id === id))),
  });
  protected readonly selectedTags = computed(() => this.tags().filter((t) => this.selected().has(t.id)));
  protected readonly allVisibleSelected = computed(
    () => this.visibleTags().length > 0 && this.visibleTags().every((t) => this.selected().has(t.id)),
  );
  protected readonly mergeInto = linkedSignal(() => this.selectedTags()[0]?.id ?? '');
  protected readonly renaming = signal<string | null>(null);
  protected readonly newTag = signal('');
  protected readonly busy = signal(false);

  // ── Category actions ──

  protected newCategory(): void {
    this.open('', { name: '', slug: '', description: '', tone: 'diy' }, null);
  }

  protected editCategory(c: AdminCategory): void {
    this.open(c.id, { name: c.name, slug: c.slug, description: c.description, tone: c.tone }, c.cover);
  }

  protected closeCategory(): void {
    const id = this.editing();
    this.editing.set(null);
    this.focus(id ? `cat-edit-${id}` : 'cat-new');
  }

  protected nameChanged(): void {
    if (!this.slugTouched) this.model.update((m) => ({ ...m, slug: slugify(m.name) }));
  }

  protected slugEdited(): void {
    this.slugTouched = true;
  }

  protected setTone(event: Event): void {
    const tone = (event.target as HTMLSelectElement).value as CategoryTone;
    this.model.update((m) => ({ ...m, tone }));
  }

  protected async move(index: number, by: -1 | 1): Promise<void> {
    const list = [...this.categories()];
    const [c] = list.splice(index, 1);
    list.splice(index + by, 0, c!);
    this.categories.set(list);
    const target = index + by === 0 ? 'down' : index + by === list.length - 1 ? 'up' : by < 0 ? 'up' : 'down';
    await this.run(this.api.reorderCategories(list.map((x) => x.id)), (cats) => this.categories.set(cats), 'The new order couldn’t be saved.');
    // After the request: the buttons are disabled while it runs, and disabled buttons can't take focus.
    this.focus(`cat-${c!.id}-${target}`);
  }

  protected async deleteCategory(c: AdminCategory): Promise<void> {
    if (!confirm(`Delete the category “${c.name}”? This can’t be undone.`)) return;
    await this.run(this.api.deleteCategory(c.id), (cats) => {
      this.categories.set(cats);
      this.toast.show(`“${c.name}” was deleted.`, 'success');
      this.focus('cat-new');
    }, 'The category couldn’t be deleted.');
  }

  // ── Tag actions ──

  protected toggle(id: string, on: boolean): void {
    this.selected.update((s) => {
      const next = new Set(s);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected toggleAll(on: boolean): void {
    const ids = this.visibleTags().map((t) => t.id);
    this.selected.update((s) => {
      const next = new Set(s);
      for (const id of ids) if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  protected async addTag(event: Event): Promise<void> {
    event.preventDefault();
    const name = this.newTag().trim();
    if (!name) return;
    await this.run(this.api.saveTag(null, { name, slug: slugify(name) }), (tags) => {
      this.tags.set(tags);
      this.newTag.set('');
      this.toast.show(`Tag “${name}” added.`, 'success');
    }, 'The tag couldn’t be added.');
  }

  protected startRename(t: AdminTag): void {
    this.renaming.set(t.id);
    this.focus(`tag-rename-${t.id}`);
  }

  protected async rename(t: AdminTag, name: string): Promise<void> {
    name = name.trim();
    this.renaming.set(null);
    if (name && name !== t.name) {
      await this.run(this.api.saveTag(t.id, { name, slug: slugify(name) }), (tags) => this.tags.set(tags), 'The tag couldn’t be renamed.');
    }
    this.focus(`tag-${t.id}-rename`);
  }

  protected cancelRename(t: AdminTag): void {
    this.renaming.set(null);
    this.focus(`tag-${t.id}-rename`);
  }

  protected async merge(): Promise<void> {
    const into = this.tags().find((t) => t.id === this.mergeInto());
    const ids = this.selectedTags().map((t) => t.id).filter((id) => id !== into?.id);
    if (!into || !ids.length) return;
    if (!confirm(`Merge ${ids.length} tag${ids.length > 1 ? 's' : ''} into “${into.name}”? Posts keep their tags under the new name.`)) return;
    await this.run(this.api.mergeTags(ids, into.id), (tags) => {
      this.tags.set(tags);
      this.selected.set(new Set());
      this.toast.show(`Merged into “${into.name}”.`, 'success');
    }, 'The tags couldn’t be merged.');
    this.focus('tag-search');
  }

  protected async deleteSelected(): Promise<void> {
    const list = this.selectedTags();
    if (!list.length || !confirm(`Delete ${list.length} tag${list.length > 1 ? 's' : ''}? They’re removed from every post. This can’t be undone.`)) return;
    await this.run(this.api.deleteTags(list.map((t) => t.id)), (tags) => {
      this.tags.set(tags);
      this.toast.show(`${list.length} tag${list.length > 1 ? 's' : ''} deleted.`, 'success');
    }, 'The tags couldn’t be deleted.');
    this.focus('tag-search');
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected focusFirstError(): void {
    afterNextRender(() => this.formEl()?.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), {
      injector: this.injector,
    });
  }

  protected error(field: FieldTree<string>): string | null {
    const state = field();
    return state.touched() && state.invalid() ? (state.errors()[0]?.message ?? null) : null;
  }

  private open(id: string, model: CategoryModel, cover: ImageRef | null): void {
    this.categoryError.set(null);
    this.slugTouched = !!id;
    this.model.set(model);
    this.cover.set(cover);
    this.catForm().reset();
    this.editing.set(id);
    this.focus('cat-name');
  }

  private async run<T>(request: Observable<T>, done: (value: T) => void, fallback: string): Promise<void> {
    this.busy.set(true);
    try {
      done(await firstValueFrom(request));
    } catch (err) {
      this.toast.show(adminError(err, fallback), 'error');
      this.loadedCategories.reload();
      this.loadedTags.reload();
    } finally {
      this.busy.set(false);
    }
  }

  private focus(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus(), { injector: this.injector });
  }
}
