import { DOCUMENT, DatePipe, DecimalPipe, Location } from '@angular/common';
import { Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { publishProblems, seoReport, SEO_DESCRIPTION_MAX, SEO_TITLE_MAX } from '../../../core/content/post-rules';
import { metaDescriptionPrompt } from '../../../core/content/ai-prompts';
import { plainText, slugify, withHeadingIds } from '../../../core/content/post-layout';
import { HasUnsavedChanges } from '../../../core/guards/admin.guards';
import { AdminPost, emptyAdminPost, POST_STATE_LABELS, PostStatus, postState } from '../../../core/models/admin';
import { ImageRef, PostAds, PostSeo } from '../../../core/models/content';
import { AdminApi, adminError, isConflict } from '../../../core/services/admin-api.service';
import { StaffAuth } from '../../../core/services/staff-auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { Icon } from '../../../shared/components/icon/icon';
import { PostBody } from '../../public/article/post-body/post-body';
import { MediaPicker } from '../shared/media-picker';
import { SeoScore, StatusBadge } from '../shared/status-badge';
import { EditorBlock, withKey } from './block-catalog';
import { BlockList } from './block-list';
import { ImageField } from './image-field';
import { CopyPrompt } from '../shared/copy-prompt';

type SideTab = 'post' | 'seo' | 'social' | 'ads';
type SaveAction = 'autosave' | 'draft' | 'review' | 'publish' | 'update' | 'unpublish';

/** Fields the editor changes; what "unsaved changes" compares. */
type Content = Omit<AdminPost, 'id' | 'updatedAt' | 'views' | 'status'>;

const AUTOSAVE_MS = 3000;


/** ISO → value for <input type="datetime-local"> in the browser's time zone. */
function toLocalInput(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

@Component({
  selector: 'app-post-editor',
  imports: [RouterLink, DatePipe, DecimalPipe, Icon, BlockList, ImageField, PostBody, StatusBadge, SeoScore, CopyPrompt],
  templateUrl: './post-editor.html',
  host: {
    class: 'block',
    '(window:beforeunload)': 'onBeforeUnload($event)',
    '(document:keydown.control.s)': 'shortcutSave($event)',
    '(document:keydown.meta.s)': 'shortcutSave($event)',
  },
})
export class PostEditor implements HasUnsavedChanges {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly location = inject(Location);
  private readonly picker = inject(MediaPicker);
  private readonly document = inject(DOCUMENT);
  protected readonly auth = inject(StaffAuth);

  /** Route param; absent on /admin/posts/new. */
  readonly id = input<string>();

  // ── Data ──
  protected readonly categories = rxResource({ stream: () => this.api.categories() });
  protected readonly authors = rxResource({ stream: () => this.api.authors() });
  protected readonly loaded = rxResource({
    params: () => this.id(),
    stream: ({ params }) => this.api.post(params),
  });

  protected readonly meta = signal<AdminPost>(emptyAdminPost());
  protected readonly body = signal<EditorBlock[]>([]);
  protected readonly ready = signal(false);
  protected readonly loadError = computed(() => (this.loaded.error() ? adminError(this.loaded.error(), 'This post couldn’t be loaded.') : null));

  // ── Editing state ──
  private readonly savedContent = signal('');
  protected readonly saving = signal(false);
  protected readonly lastSaved = signal<Date | null>(null);
  protected readonly saveError = signal<string | null>(null);
  protected readonly conflict = signal(false);
  private slugTouched = false;
  private queued: SaveAction | null = null;

  protected readonly tab = signal<SideTab>('post');
  protected readonly mode = signal<'edit' | 'preview'>('edit');
  protected readonly device = signal<'desktop' | 'mobile'>('desktop');
  protected readonly tabs: { id: SideTab; label: string }[] = [
    { id: 'post', label: 'Post' },
    { id: 'seo', label: 'SEO' },
    { id: 'social', label: 'Social' },
    { id: 'ads', label: 'Ads' },
  ];

  protected readonly blocks = computed(() => this.body().map((b) => b.block));
  private readonly content = computed<Content>(() => {
    const { id: _id, updatedAt: _u, views: _v, status: _s, ...rest } = this.meta();
    return { ...rest, blocks: this.blocks() };
  });
  private readonly contentJson = computed(() => JSON.stringify(this.content()));
  protected readonly dirty = computed(() => this.ready() && this.contentJson() !== this.savedContent());

  protected readonly state = computed(() => postState(this.meta().status, this.meta().publishedAt));
  protected readonly stateLabel = computed(() => POST_STATE_LABELS[this.state()]);
  protected readonly isLive = computed(() => this.meta().status === 'published' || this.meta().status === 'archived');
  protected readonly canPublish = computed(() => this.auth.can('posts.publish'));
  protected readonly editorial = computed(() => this.auth.can('posts.editAny'));
  protected readonly readOnly = computed(() => {
    if (this.editorial()) return false;
    const m = this.meta();
    const mine = !m.id || m.authorSlug === this.auth.user()?.authorSlug;
    return !mine || this.isLive();
  });
  protected readonly futureDate = computed(() => {
    const at = this.meta().publishedAt;
    return !!at && Date.parse(at) > Date.now();
  });

  protected readonly problems = computed(() => {
    const list = publishProblems({ ...this.meta(), blocks: this.blocks() });
    return this.meta().authorSlug ? list : ['Choose an author.', ...list];
  });
  protected readonly seo = computed(() => seoReport({ ...this.meta(), blocks: this.blocks() }));
  protected readonly titleMax = SEO_TITLE_MAX;
  protected readonly descriptionMax = SEO_DESCRIPTION_MAX;
  protected readonly metaPrompt = () =>
    metaDescriptionPrompt({
      title: this.meta().title,
      focusKeyword: this.meta().seo.focusKeyword ?? '',
      text: [this.meta().subtitle, plainText(this.blocks())].filter(Boolean).join('\n\n'),
    });
  protected readonly previewBlocks = computed(() => withHeadingIds(this.blocks()));
  protected readonly categoryName = computed(
    () => this.categories.value()?.find((c) => c.slug === this.meta().categorySlug)?.name ?? '',
  );
  protected readonly shareImage = computed(() => this.meta().seo.ogImage ?? this.meta().hero?.src ?? null);
  protected readonly publishLocal = computed(() => toLocalInput(this.meta().publishedAt));
  protected readonly tagsText = signal('');

  protected readonly saveStatus = computed(() => {
    if (this.saving()) return 'Saving…';
    if (this.saveError()) return 'Not saved';
    if (this.dirty() && !this.meta().authorSlug) return 'Not saved yet: choose an author in the Post tab';
    if (this.dirty()) return this.isLive() ? 'Unsaved changes: press Update to publish them' : 'Unsaved changes';
    const at = this.lastSaved();
    return at ? `Saved ${at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}` : this.meta().id ? 'All changes saved' : 'New post';
  });

  constructor() {
    // Load an existing post once; set up a new one when the lists it needs have arrived.
    effect(() => {
      const post = this.loaded.value();
      if (post && untracked(() => !this.ready())) untracked(() => this.init(post));
    });
    effect(() => {
      const cats = this.categories.value();
      if (!this.id() && cats && untracked(() => !this.ready())) {
        untracked(() =>
          this.init({ ...emptyAdminPost(), categorySlug: cats[0]?.slug ?? '', authorSlug: this.auth.user()?.authorSlug ?? '' }),
        );
      }
    });

    // Autosave drafts and posts in review a few seconds after the last change.
    effect((onCleanup) => {
      if (!this.dirty() || this.saving() || this.isLive() || this.readOnly() || this.conflict()) return;
      if (!this.meta().id && !this.meta().title.trim()) return; // don't create untitled posts
      if (!this.meta().authorSlug) return; // the server needs a byline; the status line says so
      const timer = setTimeout(() => void this.save('autosave'), AUTOSAVE_MS);
      onCleanup(() => clearTimeout(timer));
    });

    inject(DestroyRef).onDestroy(() => (this.queued = null));
  }

  private init(post: AdminPost): void {
    this.meta.set({ ...post, blocks: [] });
    this.body.set(post.blocks.map(withKey));
    this.tagsText.set(post.tags.join(', '));
    this.slugTouched = !!post.id;
    this.savedContent.set(this.contentJson());
    this.ready.set(true);
  }

  // ── Field updates ──

  protected set<K extends keyof AdminPost>(key: K, value: AdminPost[K]): void {
    this.meta.update((m) => ({ ...m, [key]: value }));
  }

  protected setTitle(title: string): void {
    this.meta.update((m) => ({ ...m, title, slug: this.slugTouched ? m.slug : slugify(title) }));
  }

  protected setSlug(slug: string): void {
    this.slugTouched = true;
    this.set('slug', slug.toLowerCase().replace(/[^a-z0-9-]/g, '-'));
  }

  protected setSeo(change: Partial<PostSeo>): void {
    this.meta.update((m) => {
      const seo: PostSeo = { ...m.seo, ...change };
      for (const k of Object.keys(seo) as (keyof PostSeo)[]) if (!seo[k]) delete seo[k];
      return { ...m, seo };
    });
  }

  protected setSchema(value: string): void {
    this.setSeo({ schemaType: value === 'Review' ? 'Review' : undefined });
  }

  protected setAds(change: Partial<PostAds>): void {
    this.meta.update((m) => ({ ...m, ads: { ...m.ads, ...change } }));
  }

  protected setTags(text: string): void {
    this.tagsText.set(text);
    const tags = [...new Set(text.split(',').map((t) => t.trim()).filter(Boolean))].slice(0, 20);
    this.set('tags', tags);
  }

  protected setPublishDate(local: string): void {
    this.set('publishedAt', local ? new Date(local).toISOString() : null);
  }

  protected setSponsor(change: { name?: string; url?: string }): void {
    this.meta.update((m) => {
      const next = { name: m.sponsor?.name ?? '', url: m.sponsor?.url ?? '', ...change };
      return { ...m, sponsor: next.name || next.url ? next : null };
    });
  }

  protected async chooseShareImage(): Promise<void> {
    const image = await this.picker.open('Choose a share image (1200×630 works best)');
    if (image) this.setSeo({ ogImage: image.src });
  }

  protected setHero(image: ImageRef | null | undefined): void {
    this.set('hero', image ?? null);
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected tabKey(event: KeyboardEvent, index: number): void {
    const dir = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!dir) return;
    event.preventDefault();
    const next = this.tabs[(index + dir + this.tabs.length) % this.tabs.length]!;
    this.tab.set(next.id);
    this.document.getElementById(`tab-${next.id}`)?.focus();
  }

  // ── Saving ──

  protected async save(action: SaveAction): Promise<void> {
    if (this.readOnly() || this.conflict()) return;
    if (this.saving()) {
      if (action !== 'autosave') this.queued = action;
      return;
    }
    if (action === 'publish' && this.problems().length) {
      this.toast.show(`Not ready to publish: ${this.problems().join(' ')}`, 'error');
      this.tab.set('post');
      return;
    }
    if (action === 'unpublish' && !confirm('Take this post off the site and move it back to drafts?')) return;

    const current = this.meta();
    const status: PostStatus =
      action === 'publish' || action === 'update'
        ? current.status === 'archived' && action === 'update'
          ? 'archived'
          : 'published'
        : action === 'review'
          ? 'review'
          : action === 'unpublish' || action === 'draft'
            ? 'draft'
            : current.status;

    const sentContent = this.contentJson();
    const payload: AdminPost = { ...current, blocks: this.blocks(), status };
    this.saving.set(true);
    this.saveError.set(null);
    try {
      const saved = await firstValueFrom(this.api.savePost(payload));
      // Keep what's on screen (you may have typed meanwhile); take the server's identity, status and
      // the fields it fills in (slug from the title, publish date on first publish).
      const typedMeanwhile = this.contentJson() !== sentContent;
      const fromServer = { slug: current.slug || saved.slug, publishedAt: saved.publishedAt };
      this.meta.update((m) => ({ ...m, ...fromServer, id: saved.id, status: saved.status, updatedAt: saved.updatedAt }));
      this.savedContent.set(
        typedMeanwhile ? JSON.stringify({ ...(JSON.parse(sentContent) as Content), ...fromServer }) : this.contentJson(),
      );
      this.lastSaved.set(new Date());
      if (!current.id && saved.id) this.location.replaceState(`/admin/posts/${saved.id}`);
      const done: Partial<Record<SaveAction, string>> = {
        publish: this.futureDate() ? 'Scheduled. It goes live at the publish date.' : 'Published. It’s live on the site.',
        update: 'Changes are live.',
        review: 'Submitted for review. An editor will take it from here.',
        unpublish: 'Moved back to drafts. It’s no longer on the site.',
        draft: 'Draft saved.',
      };
      if (done[action]) this.toast.show(done[action]!, 'success');
    } catch (err) {
      if (isConflict(err)) this.conflict.set(true);
      this.saveError.set(adminError(err, 'The post couldn’t be saved.'));
      if (action !== 'autosave' || isConflict(err)) this.toast.show(adminError(err, 'The post couldn’t be saved.'), 'error');
    } finally {
      this.saving.set(false);
      const next = this.queued;
      this.queued = null;
      if (next) void this.save(next);
    }
  }

  /** Throws away local edits and loads the latest saved version (after a conflict). */
  protected reloadLatest(): void {
    if (this.dirty() && !confirm('Discard your unsaved changes and load the latest saved version?')) return;
    this.conflict.set(false);
    this.saveError.set(null);
    this.ready.set(false);
    this.loaded.reload();
  }

  protected shortcutSave(event: Event): void {
    event.preventDefault();
    if (!this.ready() || this.readOnly()) return;
    void this.save(this.isLive() ? 'update' : 'draft');
  }

  hasUnsavedChanges(): boolean {
    return this.dirty() && !this.readOnly();
  }

  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) event.preventDefault();
  }
}
