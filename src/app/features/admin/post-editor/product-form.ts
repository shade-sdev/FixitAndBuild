import { DOCUMENT } from '@angular/common';
import {
  Component,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { slugify } from '../../../core/content/post-layout';
import { storeOf } from '../../../core/content/stores';
import { LinkPreview } from '../../../core/models/admin';
import { ImageRef, ProductBlock } from '../../../core/models/content';
import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { MediaUpload } from '../../../core/services/media-upload.service';
import { Icon } from '../../../shared/components/icon/icon';
import { imageFromMedia } from '../ai/media-image';
import { ImageField } from './image-field';

const EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
  'image/gif': 'gif',
};

/** A shop name for the card: the known store, else the site's own name. Networks have no shop name. */
function shopName(preview: Pick<LinkPreview, 'store' | 'siteName'>): string | undefined {
  if (preview.store && preview.store.id !== 'network') return preview.store.name;
  return preview.siteName ?? undefined;
}

/**
 * Product card fields. Paste a shop link (Amazon, AliExpress, eBay…), get the product's name, photo,
 * price and rating from the page, check the preview, and fill the card in one go. The store and its
 * affiliate ID are checked as you type, even when the shop won't share details.
 */
@Component({
  selector: 'app-product-form',
  imports: [Icon, ImageField],
  templateUrl: './product-form.html',
})
export class ProductForm {
  private readonly api = inject(AdminApi);
  private readonly uploads = inject(MediaUpload);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  readonly block = input.required<ProductBlock>();
  readonly id = input.required<string>();
  readonly changed = output<Partial<ProductBlock>>();

  protected readonly store = computed(() => storeOf(this.block().url));
  protected readonly loading = signal(false);
  protected readonly preview = signal<LinkPreview | null>(null);
  protected readonly error = signal<string | null>(null);
  protected readonly savePhoto = signal(true);
  protected readonly applying = signal(false);

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  private focus(suffix: string): void {
    afterNextRender(() => this.document.getElementById(`${this.id()}-${suffix}`)?.focus(), {
      injector: this.injector,
    });
  }

  protected setUrl(url: string): void {
    const b = this.block();
    const before = storeOf(b.url);
    const after = storeOf(url);
    const name = (s: typeof after) => (s && s.id !== 'network' ? s.name : undefined);
    // Follow the link's shop unless someone typed their own store name.
    const store = !b.store || b.store === name(before) ? name(after) : b.store;
    this.changed.emit({ url, store });
    if (this.preview() && this.preview()!.url !== url.trim()) this.preview.set(null);
    this.error.set(null);
  }

  protected rating(event: Event): number | undefined {
    const n = Number(this.value(event));
    return this.value(event) === '' || !Number.isFinite(n)
      ? undefined
      : Math.min(5, Math.max(0, n));
  }

  protected async fetch(): Promise<void> {
    const url = this.block().url.trim();
    if (!url) {
      this.error.set('Paste a product link first.');
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    this.preview.set(null);
    try {
      const p = await firstValueFrom(this.api.linkPreview(url));
      this.preview.set(p);
      this.savePhoto.set(!!p.image);
      this.focus('apply');
    } catch (err) {
      this.error.set(adminError(err, 'The product details couldn’t be read. Fill them in below.'));
    } finally {
      this.loading.set(false);
    }
  }

  protected async apply(): Promise<void> {
    const p = this.preview();
    if (!p) return;
    this.applying.set(true);
    const change: Partial<ProductBlock> = {
      name: p.title,
      url: p.url,
      store: shopName(p) ?? this.block().store,
      ...(p.price ? { price: p.price } : {}),
      ...(p.rating ? { rating: p.rating } : {}),
    };
    try {
      if (this.savePhoto() && p.image) {
        const image = await this.importPhoto(p.image, p.title);
        if (image) change.image = image;
      }
      this.changed.emit(change);
      this.preview.set(null);
      this.focus('name');
    } finally {
      this.applying.set(false);
    }
  }

  /** Downloads the product photo (through the API: shops don't allow cross-site reads) into the library. */
  private async importPhoto(src: string, title: string): Promise<ImageRef | null> {
    try {
      const { mime, data } = await firstValueFrom(this.api.linkPreviewImage(src));
      const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
      const name = `${slugify(title).slice(0, 50) || 'product'}.${EXT[mime] ?? 'jpg'}`;
      const [item] = await this.uploads.upload([new File([bytes], name, { type: mime })]);
      if (!item) throw new Error('upload failed');
      const alt = title.slice(0, 300);
      // Describe it in the library too, so the next post that uses it has alt text.
      void firstValueFrom(
        this.api.updateMedia(item.id, { alt, caption: '', credit: '', focal: item.focal }),
      ).catch(() => undefined);
      return { ...imageFromMedia(item), alt };
    } catch (err) {
      this.error.set(
        `${adminError(err, 'The product photo couldn’t be saved.')} The other details were filled in.`,
      );
      return null;
    }
  }
}
