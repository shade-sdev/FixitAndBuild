import { Component, computed, inject } from '@angular/core';

import { ToastService } from '../../../core/services/toast.service';
import { Icon } from '../../../shared/components/icon/icon';

/** Status messages. Successes are polite announcements; errors are alerts and stay until dismissed. */
@Component({
  selector: 'app-toast-region',
  imports: [Icon],
  template: `
    <div class="pointer-events-none fixed right-4 bottom-4 z-50 flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2">
      <div role="status" aria-live="polite" class="contents">
        @for (t of polite(); track t.id) {
          <div class="pointer-events-auto flex items-start gap-3 rounded-md border border-outline-variant bg-surface-container p-3 text-body-md shadow-soft">
            <app-icon [name]="t.type === 'success' ? 'circle-check' : 'info'" class="mt-0.5 size-5" [class.text-success]="t.type === 'success'" />
            <p class="flex-1">{{ t.message }}</p>
            <button type="button" class="-m-1 rounded p-1 text-on-surface-variant hover:text-on-surface" (click)="toasts.dismiss(t.id)">
              <app-icon name="x" class="size-4" label="Dismiss" />
            </button>
          </div>
        }
      </div>
      <div role="alert" class="contents">
        @for (t of errors(); track t.id) {
          <div class="pointer-events-auto flex items-start gap-3 rounded-md border border-error/40 bg-surface-container p-3 text-body-md shadow-soft">
            <app-icon name="circle-x" class="mt-0.5 size-5 text-error" />
            <p class="flex-1">{{ t.message }}</p>
            <button type="button" class="-m-1 rounded p-1 text-on-surface-variant hover:text-on-surface" (click)="toasts.dismiss(t.id)">
              <app-icon name="x" class="size-4" label="Dismiss" />
            </button>
          </div>
        }
      </div>
    </div>
  `,
})
export class ToastRegion {
  protected readonly toasts = inject(ToastService);
  protected readonly polite = computed(() => this.toasts.toasts().filter((t) => t.type !== 'error'));
  protected readonly errors = computed(() => this.toasts.toasts().filter((t) => t.type === 'error'));
}
