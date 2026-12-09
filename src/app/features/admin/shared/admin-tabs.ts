import { DOCUMENT } from '@angular/common';
import { Component, inject, input, model } from '@angular/core';

export interface AdminTab {
  id: string;
  label: string;
  /** Small count shown after the label (e.g. number of issues). */
  badge?: number | null;
}

/**
 * Tab bar (WAI-ARIA tabs, arrow keys move between tabs). The page renders the panels:
 * `<div role="tabpanel" [id]="prefix + '-panel-' + id" [attr.aria-labelledby]="prefix + '-tab-' + id">`.
 */
@Component({
  selector: 'app-admin-tabs',
  template: `
    <div role="tablist" [attr.aria-label]="label()" class="flex gap-1 overflow-x-auto overflow-y-hidden border-b border-outline-variant">
      @for (t of tabs(); track t.id; let i = $index) {
        <button
          type="button"
          role="tab"
          [id]="prefix() + '-tab-' + t.id"
          [attr.aria-selected]="selected() === t.id"
          [attr.aria-controls]="prefix() + '-panel-' + t.id"
          [tabindex]="selected() === t.id ? 0 : -1"
          class="-mb-px flex min-h-11 shrink-0 items-center gap-1.5 border-b-2 px-3 text-body-md"
          [class]="selected() === t.id ? 'border-primary font-medium' : 'border-transparent text-on-surface-variant hover:text-on-surface'"
          (click)="selected.set(t.id)"
          (keydown)="key($event, i)"
        >
          {{ t.label }}
          @if (t.badge) {
            <span class="rounded-full bg-surface-container-high px-1.5 font-mono text-mono-sm">{{ t.badge }}</span>
          }
        </button>
      }
    </div>
  `,
})
export class AdminTabs {
  private readonly document = inject(DOCUMENT);

  readonly tabs = input.required<AdminTab[]>();
  readonly label = input.required<string>();
  readonly prefix = input.required<string>();
  readonly selected = model.required<string>();

  protected key(event: KeyboardEvent, index: number): void {
    const tabs = this.tabs();
    const next =
      event.key === 'ArrowRight' ? (index + 1) % tabs.length
      : event.key === 'ArrowLeft' ? (index - 1 + tabs.length) % tabs.length
      : event.key === 'Home' ? 0
      : event.key === 'End' ? tabs.length - 1
      : -1;
    if (next < 0) return;
    event.preventDefault();
    this.selected.set(tabs[next]!.id);
    this.document.getElementById(`${this.prefix()}-tab-${tabs[next]!.id}`)?.focus();
  }
}
