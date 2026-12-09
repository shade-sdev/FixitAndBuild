import {
  Component,
  ElementRef,
  Service,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { firstValueFrom } from 'rxjs';

import { MediaItem } from '../../../core/models/admin';
import { ImageRef } from '../../../core/models/content';
import { AdminApi } from '../../../core/services/admin-api.service';
import { StaffAuth } from '../../../core/services/staff-auth.service';
import { Icon } from '../../../shared/components/icon/icon';
import { altTextPrompt } from '../../../core/content/ai-prompts';
import { CopyPrompt } from './copy-prompt';
import { FocalPicker } from './focal-picker';
import { MediaBrowser } from './media-browser';

export interface PickedImage {
  image: ImageRef;
  /** The file's original name, as uploaded. */
  filename: string;
}

interface PickRequest {
  title: string;
  resolve: (picked: PickedImage | null) => void;
}

/** Opens the media picker from anywhere in the backoffice: `await picker.open()` → ImageRef or null. */
@Service()
export class MediaPicker {
  readonly request = signal<PickRequest | null>(null);

  open(title = 'Choose an image'): Promise<ImageRef | null> {
    return this.openFile(title).then((picked) => picked?.image ?? null);
  }

  /** Like open(), with the file's original name too. */
  openFile(title = 'Choose an image'): Promise<PickedImage | null> {
    this.request()?.resolve(null);
    return new Promise((resolve) => this.request.set({ title, resolve }));
  }

  finish(picked: PickedImage | null): void {
    const r = this.request();
    this.request.set(null);
    r?.resolve(picked);
  }
}

/** The picker dialog; rendered once by the admin layout. Focus returns to the opener on close. */
@Component({
  selector: 'app-media-picker-host',
  imports: [MediaBrowser, FocalPicker, Icon, CopyPrompt],
  template: `
    <dialog
      #dialog
      class="m-auto max-h-[92dvh] w-[min(1200px,96vw)] rounded-lg border border-outline-variant bg-surface p-0 text-on-surface backdrop:bg-black/50"
      aria-labelledby="picker-title"
      (close)="onClose()"
    >
      @if (picker.request(); as r) {
        <div class="flex max-h-[92dvh] flex-col">
          <div class="flex items-center justify-between gap-2 border-b border-outline-variant px-gutter-lg py-gutter-md">
            <h2 id="picker-title" class="font-headline text-headline-sm">{{ r.title }}</h2>
            <button type="button" class="icon-btn size-9" (click)="picker.finish(null)"><app-icon name="x" class="size-5" label="Close" /></button>
          </div>
          <div class="grid min-h-0 flex-1 grid-cols-1 overflow-y-auto lg:grid-cols-[1fr_340px] lg:overflow-hidden">
            <div class="p-gutter-lg lg:overflow-y-auto">
              <app-media-browser idPrefix="picker" onlyKind="image" [selectedId]="chosen()?.id ?? null" (choose)="chosen.set($event)" (uploaded)="chosen.set($event[0] ?? null)" />
            </div>
            <div class="border-t border-outline-variant p-gutter-lg lg:overflow-y-auto lg:border-t-0 lg:border-l">
              @if (chosen(); as c) {
                <form class="flex flex-col gap-gutter-md" novalidate (submit)="insert($event)">
                  <app-focal-picker [src]="c.url" [(focal)]="focal" />
                  <div>
                    <label for="picker-alt" class="field-label">Alt text <span class="text-error" aria-hidden="true">*</span></label>
                    <textarea
                      id="picker-alt"
                      class="input min-h-20"
                      maxlength="300"
                      required
                      [value]="alt()"
                      (input)="alt.set(value($event))"
                      [attr.aria-invalid]="tried() && !alt().trim()"
                      aria-describedby="picker-alt-hint"
                    ></textarea>
                    <p id="picker-alt-hint" class="field-hint" [class.text-error]="tried() && !alt().trim()">
                      {{ tried() && !alt().trim() ? 'Describe the image before inserting it.' : 'What does the image show? Read aloud to people using screen readers.' }}
                    </p>
                  </div>
                  <div class="flex flex-wrap items-center gap-gutter-sm">
                    <app-copy-prompt [text]="altPrompt" label="Copy AI prompt for alt text" [small]="true" describedBy="picker-alt-ai-hint" />
                    <span id="picker-alt-ai-hint" class="text-body-sm text-on-surface-variant">Attach the photo in your AI chat, then paste its answer above.</span>
                  </div>
                  <button type="submit" class="btn-primary">Insert image</button>
                </form>
              } @else {
                <p class="text-body-md text-on-surface-variant">Choose an image, or upload one.</p>
              }
            </div>
          </div>
        </div>
      }
    </dialog>
  `,
})
export class MediaPickerHost {
  protected readonly picker = inject(MediaPicker);
  private readonly api = inject(AdminApi);
  private readonly auth = inject(StaffAuth);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  protected readonly chosen = signal<MediaItem | null>(null);
  protected readonly altPrompt = () => {
    const c = this.chosen();
    return c ? altTextPrompt(c.filename, c.url) : '';
  };
  protected readonly alt = linkedSignal(() => this.chosen()?.alt ?? '');
  protected readonly focal = linkedSignal(() => this.chosen()?.focal ?? { x: 50, y: 50 });
  protected readonly tried = linkedSignal({ source: this.chosen, computation: () => false });
  private readonly open = computed(() => !!this.picker.request());

  constructor() {
    effect(() => {
      const el = this.dialog().nativeElement;
      if (this.open() && !el.open) {
        untracked(() => this.chosen.set(null));
        el.showModal();
      } else if (!this.open() && el.open) {
        el.close();
      }
    });
  }

  protected onClose(): void {
    if (this.picker.request()) this.picker.finish(null);
  }

  protected value(event: Event): string {
    return (event.target as HTMLTextAreaElement).value;
  }

  protected async insert(event: Event): Promise<void> {
    event.preventDefault();
    const item = this.chosen();
    const alt = this.alt().trim();
    this.tried.set(true);
    if (!alt) (event.target as HTMLFormElement).querySelector<HTMLElement>('#picker-alt')?.focus();
    if (!item || !alt) return;
    const focal = this.focal();

    // First description wins in the library too, so the next post that uses this file gets it.
    const canEdit = this.auth.can('media.manageAny') || item.uploadedBy === this.auth.user()?.id;
    if (canEdit && (!item.alt || item.focal.x !== focal.x || item.focal.y !== focal.y)) {
      void firstValueFrom(
        this.api.updateMedia(item.id, { alt: item.alt || alt, caption: item.caption, credit: item.credit, focal }),
      ).catch(() => undefined);
    }

    const image: ImageRef = { src: item.url, alt };
    if (item.width && item.height) {
      image.width = item.width;
      image.height = item.height;
    }
    if (item.caption) image.caption = item.caption;
    if (item.credit) image.credit = item.credit;
    if (focal.x !== 50 || focal.y !== 50) image.focal = focal;
    this.picker.finish({ image, filename: item.filename });
  }
}
