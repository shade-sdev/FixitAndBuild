import { DOCUMENT, DatePipe } from '@angular/common';
import {
  Component,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom, forkJoin, map } from 'rxjs';

import {
  AdminPost,
  AdminPostRow,
  AUTO_NETWORKS,
  SHARE_NETWORKS,
  ShareItem,
  ShareNetwork,
  isJpegUrl,
} from '../../../core/models/admin';
import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { MediaUpload } from '../../../core/services/media-upload.service';
import { SiteSettingsService } from '../../../core/services/site-settings.service';
import { ToastService } from '../../../core/services/toast.service';
import { Icon } from '../../../shared/components/icon/icon';
import { IconName } from '../../../shared/components/icon/icons';
import { AdminTab, AdminTabs } from '../shared/admin-tabs';
import { SHARE_SIZES, ShareSize, readTheme, renderShareImage } from './share-image';

const NETWORK_INFO: Record<ShareNetwork, { label: string; icon: IconName; limit: number | null }> =
  {
    facebook: { label: 'Facebook', icon: 'facebook', limit: null },
    x: { label: 'X', icon: 'x-brand', limit: 280 },
    pinterest: { label: 'Pinterest', icon: 'pinterest', limit: 500 },
    instagram: { label: 'Instagram', icon: 'instagram', limit: 2200 },
    linkedin: { label: 'LinkedIn', icon: 'linkedin', limit: 3000 },
  };

interface Composer {
  networks: ShareNetwork[];
  message: string;
  /** Image for networks that take one (Instagram, Pinterest); link cards use the post's share image. */
  imageUrl: string | null;
  when: 'now' | 'later';
  /** datetime-local value. */
  at: string;
}

interface Generated {
  size: ShareSize;
  url: string;
  blob: Blob;
  /** Public URL once saved to the media library. */
  saved: string | null;
}

const hashtag = (tag: string) =>
  '#' +
  tag
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => (i ? w[0]!.toUpperCase() + w.slice(1) : w))
    .join('');

/** Share images for a post, and the queue of social posts (Facebook goes out by itself). */
@Component({
  selector: 'app-social',
  imports: [DatePipe, RouterLink, Icon, AdminTabs],
  templateUrl: './social.html',
  host: { class: 'block' },
})
export class Social {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly uploads = inject(MediaUpload);
  private readonly site = inject(SiteSettingsService).settings;
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly tab = signal('queue');
  protected readonly networks = SHARE_NETWORKS;
  protected readonly info = NETWORK_INFO;
  protected readonly sizes = Object.entries(SHARE_SIZES).map(([id, s]) => ({
    id: id as ShareSize,
    ...s,
  }));

  protected readonly queue = rxResource({ stream: () => this.api.shares() });
  protected readonly status = rxResource({ stream: () => this.api.socialStatus() });
  protected readonly now = signal(Date.now());

  protected readonly tabs = computed<AdminTab[]>(() => [
    { id: 'queue', label: 'Queue', badge: this.upcoming().length || null },
    { id: 'new', label: 'Share a post' },
  ]);
  protected readonly upcoming = computed(() =>
    (this.queue.value() ?? [])
      .filter((i) => i.status !== 'sent')
      .sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt)),
  );
  protected readonly shared = computed(() =>
    (this.queue.value() ?? []).filter((i) => i.status === 'sent'),
  );

  constructor() {
    const timer = setInterval(() => this.now.set(Date.now()), 30_000);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      for (const g of this.images()) URL.revokeObjectURL(g.url);
    });
  }

  // ── Choosing a post ──

  protected readonly search = signal('');
  protected readonly posts = rxResource({
    params: () => ({ q: this.search().trim() }),
    stream: ({ params }) =>
      forkJoin([
        this.api.posts({ status: 'published', q: params.q }),
        this.api.posts({ status: 'scheduled', q: params.q }),
      ]).pipe(map(([live, scheduled]) => [...scheduled.items, ...live.items])),
  });
  protected readonly chosen = signal<{ row: AdminPostRow; post: AdminPost } | null>(null);
  protected readonly loadingPost = signal(false);

  protected async choose(row: AdminPostRow): Promise<void> {
    this.loadingPost.set(true);
    try {
      const post = await firstValueFrom(this.api.post(row.id));
      this.chosen.set({ row, post });
      this.resetComposer(row, post);
      this.focus('share-chosen');
      void this.generate();
    } catch (err) {
      this.toast.show(adminError(err, 'The post couldn’t be loaded.'), 'error');
    } finally {
      this.loadingPost.set(false);
    }
  }

  protected changePost(): void {
    this.chosen.set(null);
    for (const g of this.images()) URL.revokeObjectURL(g.url);
    this.images.set([]);
    this.focus('share-search');
  }

  // ── Share images ──

  protected readonly images = signal<Generated[]>([]);
  protected readonly generating = signal(false);
  protected readonly imageError = signal<string | null>(null);
  protected readonly savingImage = signal<ShareSize | null>(null);

  protected async generate(): Promise<void> {
    const c = this.chosen();
    if (!c) return;
    this.generating.set(true);
    this.imageError.set(null);
    for (const g of this.images()) URL.revokeObjectURL(g.url);
    this.images.set([]);
    try {
      const theme = readTheme(this.document);
      const data = {
        title: c.post.title,
        category: c.row.category?.name ?? '',
        siteName: this.site().name,
        hero: c.post.hero,
      };
      const out: Generated[] = [];
      for (const s of this.sizes) {
        const blob = await renderShareImage(s.id, data, theme, this.document);
        out.push({ size: s.id, blob, url: URL.createObjectURL(blob), saved: null });
      }
      this.images.set(out);
    } catch (err) {
      this.imageError.set(
        err instanceof DOMException && err.name === 'SecurityError'
          ? 'The hero image is on a site that doesn’t allow this. Use a hero image from the media library.'
          : adminError(err, 'The share images couldn’t be created.'),
      );
    } finally {
      this.generating.set(false);
    }
  }

  protected fileName(size: ShareSize): string {
    return `${this.chosen()?.post.slug ?? 'post'}-${size}-${SHARE_SIZES[size].width}x${SHARE_SIZES[size].height}.jpg`;
  }

  /** Uploads one image to the media library; the link preview size can become the post's share image. */
  protected async save(g: Generated, useForPost: boolean): Promise<void> {
    const c = this.chosen();
    if (!c) return;
    this.savingImage.set(g.size);
    try {
      const url = await this.ensureSaved(g);
      if (useForPost) {
        // Fresh copy, so a save made since we loaded isn't overwritten.
        const post = await firstValueFrom(this.api.post(c.post.id!));
        const saved = await firstValueFrom(
          this.api.savePost({ ...post, seo: { ...post.seo, ogImage: url } }),
        );
        this.chosen.set({ row: c.row, post: saved });
        this.toast.show('Saved, and set as the post’s share image.', 'success');
      } else {
        this.toast.show('Saved to the media library.', 'success');
      }
      if (g.size !== 'og' || useForPost)
        this.composer.update((m) => ({ ...m, imageUrl: m.imageUrl ?? url }));
    } catch (err) {
      this.toast.show(adminError(err, 'The image couldn’t be saved.'), 'error');
    } finally {
      this.savingImage.set(null);
    }
  }

  /** The image's address in the media library, uploading it first if needed. */
  private async ensureSaved(g: Generated): Promise<string> {
    const current = this.images().find((x) => x.size === g.size)?.saved ?? g.saved;
    if (current) return current;
    const title = this.chosen()?.post.title ?? '';
    const [item] = await this.uploads.upload([
      new File([g.blob], this.fileName(g.size), { type: 'image/jpeg' }),
    ]);
    if (!item) throw new Error('The upload failed.');
    void firstValueFrom(
      this.api.updateMedia(item.id, {
        alt: `${title} (share image)`,
        caption: '',
        credit: '',
        focal: item.focal,
      }),
    ).catch(() => undefined);
    this.images.update((list) =>
      list.map((x) => (x.size === g.size ? { ...x, saved: item.url } : x)),
    );
    return item.url;
  }

  // ── Composer ──

  protected readonly composer = signal<Composer>({
    networks: ['facebook'],
    message: '',
    imageUrl: null,
    when: 'now',
    at: '',
  });
  protected readonly composeError = signal<string | null>(null);
  protected readonly queuing = signal(false);

  protected readonly link = computed(() => {
    const c = this.chosen();
    return c ? `${this.document.location.origin}/posts/${c.post.slug}` : '';
  });
  /** Per network: characters used (X counts any link as 23). */
  protected readonly lengths = computed(() => {
    const m = this.composer().message;
    return Object.fromEntries(
      SHARE_NETWORKS.map((n) => [
        n,
        n === 'x' ? m.replace(/https?:\/\/\S+/g, 'x'.repeat(23)).length + 24 : m.length,
      ]),
    ) as Record<ShareNetwork, number>;
  });
  protected readonly tooLong = computed(() =>
    this.composer().networks.filter(
      (n) => NETWORK_INFO[n].limit !== null && this.lengths()[n] > NETWORK_INFO[n].limit!,
    ),
  );
  protected readonly imageChoices = computed(() => {
    const c = this.chosen();
    const list: { url: string; label: string; jpeg: boolean }[] = [];
    const add = (url: string, label: string) => {
      if (!list.some((l) => l.url === url)) list.push({ url, label, jpeg: isJpegUrl(url) });
    };
    for (const g of this.images()) if (g.saved) add(g.saved, `${SHARE_SIZES[g.size].label} image`);
    if (c?.post.seo.ogImage) add(c.post.seo.ogImage, 'Post’s share image');
    if (c?.post.hero?.src) add(c.post.hero.src, 'Hero image');
    return list;
  });

  private resetComposer(row: AdminPostRow, post: AdminPost): void {
    const tags = post.tags.slice(0, 3).map(hashtag).join(' ');
    const message = [post.excerpt.trim(), tags].filter(Boolean).join('\n\n');
    const live = !!row.publishedAt && Date.parse(row.publishedAt) <= Date.now();
    this.composer.set({
      networks: AUTO_NETWORKS.filter((n) => this.connected(n)),
      message,
      imageUrl: null,
      when: live ? 'now' : 'later',
      at: live ? '' : this.localInput(row.publishedAt!),
    });
    this.composeError.set(null);
  }

  protected toggleNetwork(n: ShareNetwork, on: boolean): void {
    this.composer.update((m) => ({
      ...m,
      networks: on
        ? SHARE_NETWORKS.filter((x) => x === n || m.networks.includes(x))
        : m.networks.filter((x) => x !== n),
    }));
  }

  protected patchComposer(patch: Partial<Composer>): void {
    this.composer.update((m) => ({ ...m, ...patch }));
  }

  protected async queueIt(): Promise<void> {
    const c = this.chosen();
    const m = this.composer();
    if (!c) return;
    this.composeError.set(null);
    if (!m.networks.length) return this.fail('Choose at least one network.', 'share-net-facebook');
    if (!m.message.trim()) return this.fail('Write the message.', 'share-message');
    if (this.tooLong().length)
      return this.fail(
        `Too long for ${this.tooLong()
          .map((n) => NETWORK_INFO[n].label)
          .join(' and ')}.`,
        'share-message',
      );
    if (m.when === 'later' && (!m.at || Number.isNaN(Date.parse(m.at))))
      return this.fail('Choose the date and time.', 'share-at');
    const square = this.images().find((g) => g.size === 'square');
    if (m.networks.includes('instagram') && !isJpegUrl(m.imageUrl) && !square)
      return this.fail(
        'Instagram needs an image: wait for the share images, or choose a JPEG image.',
        'share-images-title',
      );
    this.queuing.set(true);
    try {
      let imageUrl = m.imageUrl;
      // Instagram takes only JPEG: unless one was chosen, it gets the square share image.
      if (m.networks.includes('instagram') && !isJpegUrl(imageUrl)) {
        imageUrl = await this.ensureSaved(square!);
        this.patchComposer({ imageUrl });
      }
      const list = await firstValueFrom(
        this.api.addShares({
          postId: c.post.id!,
          networks: m.networks,
          message: m.message.trim(),
          imageUrl,
          scheduledAt: m.when === 'later' ? new Date(m.at).toISOString() : null,
        }),
      );
      this.queue.set(list);
      // Facebook and Instagram items due now go out at once; the others wait for you in the queue.
      if (m.when === 'now' && m.networks.some((n) => this.connected(n))) this.queue.reload();
      this.toast.show(
        m.networks.length === 1
          ? 'Added to the queue.'
          : `Added ${m.networks.length} items to the queue.`,
        'success',
      );
      this.tab.set('queue');
      this.focus('queue-title');
    } catch (err) {
      this.composeError.set(adminError(err, 'The posts couldn’t be queued.'));
      this.focus('share-error');
    } finally {
      this.queuing.set(false);
    }
  }

  private fail(message: string, focusId: string): void {
    this.composeError.set(message);
    this.focus(focusId);
  }

  // ── Queue actions ──

  protected due(item: ShareItem): boolean {
    // A minute's leeway: "now" items are stamped by the server, whose clock may be a little ahead.
    return Date.parse(item.scheduledAt) <= this.now() + 60_000;
  }

  /** Whether the site posts to this network by itself. */
  protected connected(n: ShareNetwork): boolean {
    const s = this.status.value();
    return n === 'facebook' ? !!s?.facebookConnected : n === 'instagram' ? !!s?.instagramConnected : false;
  }

  /** Posted by the site itself: Facebook with a token saved, Instagram when linked to that Page. */
  protected automatic(item: ShareItem): boolean {
    return this.connected(item.network);
  }

  protected async postNow(item: ShareItem): Promise<void> {
    await this.run(async () => {
      this.queue.set(await firstValueFrom(this.api.sendShare(item.id)));
      const after = this.queue.value()?.find((i) => i.id === item.id);
      this.toast.show(
        after?.status === 'sent'
          ? `Posted to ${NETWORK_INFO[item.network].label}.`
          : (after?.error ?? 'Posting failed.'),
        after?.status === 'sent' ? 'success' : 'error',
      );
    }, 'Posting failed.');
  }

  /** Opens the network's share page (message copied, since most don't accept it in the link). */
  protected async shareByHand(item: ShareItem): Promise<void> {
    const url = encodeURIComponent(`${this.document.location.origin}/posts/${item.post.slug}`);
    const text = encodeURIComponent(item.message);
    const target = {
      facebook: `https://www.facebook.com/sharer/sharer.php?u=${url}`,
      x: `https://x.com/intent/post?text=${text}&url=${url}`,
      linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${url}`,
      pinterest: `https://www.pinterest.com/pin/create/button/?url=${url}&description=${text}${item.imageUrl ? `&media=${encodeURIComponent(item.imageUrl)}` : ''}`,
      // Instagram has no share link: open the image to save it, and paste the caption in the app.
      instagram: item.imageUrl ?? 'https://www.instagram.com/',
    }[item.network];
    let copied = false;
    try {
      await navigator.clipboard.writeText(item.message);
      copied = true;
      if (item.network === 'facebook' || item.network === 'linkedin')
        this.toast.show('Message copied: paste it into the post.', 'info');
    } catch {
      // Clipboard blocked: the message is on screen to copy by hand.
    }
    if (item.network === 'instagram')
      this.toast.show(
        `${copied ? 'Caption copied. ' : ''}Save the image that opened, then post it from the Instagram app.`,
        'info',
      );
    this.document.defaultView?.open(target, '_blank', 'noopener');
    this.opened.update((s) => new Set(s).add(item.id));
  }

  /** Items whose share page was opened, so "Mark as shared" is offered. */
  protected readonly opened = signal<ReadonlySet<string>>(new Set());

  protected async markShared(item: ShareItem): Promise<void> {
    await this.run(async () => {
      this.queue.set(await firstValueFrom(this.api.updateShare(item.id, { action: 'mark-sent' })));
      this.toast.show('Marked as shared.', 'success');
      this.focus('queue-title');
    }, 'It couldn’t be updated.');
  }

  protected async retry(item: ShareItem): Promise<void> {
    await this.run(async () => {
      this.queue.set(await firstValueFrom(this.api.updateShare(item.id, { action: 'retry' })));
      this.toast.show('Back in the queue.', 'success');
    }, 'It couldn’t be retried.');
  }

  protected async remove(item: ShareItem): Promise<void> {
    const sent = item.status === 'sent';
    if (
      !confirm(
        sent
          ? 'Remove this from the history? The post on the network stays.'
          : `Remove this ${NETWORK_INFO[item.network].label} post from the queue?`,
      )
    )
      return;
    await this.run(async () => {
      this.queue.set(await firstValueFrom(this.api.deleteShare(item.id)));
      this.toast.show('Removed.', 'success');
      this.focus('queue-title');
    }, 'It couldn’t be removed.');
  }

  private async run(fn: () => Promise<void>, fallback: string): Promise<void> {
    try {
      await fn();
    } catch (err) {
      this.toast.show(adminError(err, fallback), 'error');
    }
  }

  // ── Helpers ──

  /** ISO → value for <input type="datetime-local"> in the user's time zone. */
  protected localInput(iso: string): string {
    const d = new Date(iso);
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  private focus(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus(), { injector: this.injector });
  }
}
