import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { MediaDetail } from '../../../core/models/admin';
import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { StaffAuth } from '../../../core/services/staff-auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { Icon } from '../../../shared/components/icon/icon';
import { FileSizePipe } from '../shared/file-size.pipe';
import { altTextPrompt } from '../../../core/content/ai-prompts';
import { CopyPrompt } from '../shared/copy-prompt';
import { FocalPicker } from '../shared/focal-picker';

interface Draft {
  alt: string;
  caption: string;
  credit: string;
  focal: { x: number; y: number };
}

/** Details of one file: describe it, set its focal point, see where it's used, delete it. */
@Component({
  selector: 'app-media-details',
  imports: [DatePipe, RouterLink, Icon, FileSizePipe, FocalPicker, CopyPrompt],
  templateUrl: './media-details.html',
  host: { class: 'block' },
})
export class MediaDetails {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly auth = inject(StaffAuth);

  readonly mediaId = input.required<string>();

  protected readonly altPrompt = () => {
    const m = this.item.value();
    return m ? altTextPrompt(m.filename, m.url, m.usedIn.map((p) => `“${p.title}”`).join(', ')) : '';
  };
  readonly changed = output<void>();
  readonly deleted = output<void>();

  protected readonly item = rxResource({ params: () => this.mediaId(), stream: ({ params }) => this.api.mediaItem(params) });
  protected readonly draft = linkedSignal<MediaDetail | undefined, Draft>({
    source: () => this.item.value(),
    computation: (m) => ({ alt: m?.alt ?? '', caption: m?.caption ?? '', credit: m?.credit ?? '', focal: m?.focal ?? { x: 50, y: 50 } }),
  });
  protected readonly saving = signal(false);
  protected readonly loadError = computed(() => (this.item.error() ? adminError(this.item.error()) : null));
  protected readonly dirty = computed(() => {
    const m = this.item.value();
    const d = this.draft();
    return !!m && (m.alt !== d.alt || m.caption !== d.caption || m.credit !== d.credit || m.focal.x !== d.focal.x || m.focal.y !== d.focal.y);
  });
  protected readonly canManage = computed(() => {
    const m = this.item.value();
    return !!m && (this.auth.can('media.manageAny') || m.uploadedBy === this.auth.user()?.id);
  });

  protected patch(change: Partial<Draft>): void {
    this.draft.update((d) => ({ ...d, ...change }));
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected async save(event: Event): Promise<void> {
    event.preventDefault();
    if (this.saving()) return;
    this.saving.set(true);
    try {
      const updated = await firstValueFrom(this.api.updateMedia(this.mediaId(), this.draft()));
      this.item.set(updated);
      this.toast.show('File details saved. Posts that already use it keep their own alt text.', 'success');
      this.changed.emit();
    } catch (err) {
      this.toast.show(adminError(err), 'error');
    } finally {
      this.saving.set(false);
    }
  }

  protected async remove(): Promise<void> {
    const m = this.item.value();
    if (!m || !confirm(`Delete ${m.filename} permanently? This can’t be undone.`)) return;
    try {
      await firstValueFrom(this.api.deleteMedia(m.id));
      this.toast.show(`${m.filename} deleted.`, 'success');
      this.deleted.emit();
    } catch (err) {
      this.toast.show(adminError(err), 'error');
    }
  }

  protected async copy(url: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(url);
      this.toast.show('Link copied.', 'success');
    } catch {
      this.toast.show('Couldn’t copy. Select the link and copy it yourself.', 'error');
    }
  }
}
