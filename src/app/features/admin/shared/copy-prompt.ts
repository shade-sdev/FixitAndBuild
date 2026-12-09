import { DOCUMENT } from '@angular/common';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';

import { Icon } from '../../../shared/components/icon/icon';

let nextId = 0;

/**
 * Copies a prompt for an outside AI chat. The text is built on click, so it's always current. When
 * the browser refuses the clipboard, the prompt is shown selected so it can be copied by hand.
 */
@Component({
  selector: 'app-copy-prompt',
  imports: [Icon],
  template: `
    <div class="flex flex-col gap-gutter-sm">
      <div class="flex">
        <button
          type="button"
          [class]="small() ? 'btn-outline btn-sm' : 'btn-primary'"
          [attr.aria-describedby]="describedBy() || null"
          (click)="copy()"
        >
          <app-icon [name]="copied() ? 'check' : 'copy'" class="size-4" />
          {{ copied() ? 'Copied' : label() }}
        </button>
      </div>
      <span class="sr-only" aria-live="polite">{{
        copied() ? 'Prompt copied to the clipboard' : ''
      }}</span>
      @if (manual(); as text) {
        <div class="flex flex-col gap-1">
          <label [for]="id" class="field-label"
            >The browser blocked copying: select the prompt and press Ctrl+C (⌘C on a Mac)</label
          >
          <textarea
            #manualBox
            [id]="id"
            class="input min-h-40 font-mono text-body-sm"
            readonly
            [value]="text"
          ></textarea>
          <div>
            <button type="button" class="btn-outline btn-sm" (click)="manual.set(null)">
              Hide prompt
            </button>
          </div>
        </div>
      }
    </div>
  `,
  host: { class: 'inline-flex max-w-full' },
})
export class CopyPrompt {
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly manualBox = viewChild<ElementRef<HTMLTextAreaElement>>('manualBox');

  readonly text = input.required<() => string>();
  readonly label = input('Copy AI prompt');
  readonly small = input(false);
  readonly describedBy = input('');

  protected readonly id = `copy-prompt-${nextId++}`;
  protected readonly copied = signal(false);
  protected readonly manual = signal<string | null>(null);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected async copy(): Promise<void> {
    const text = this.text()();
    if ((await this.writeClipboard(text)) || this.execCopy(text)) {
      this.manual.set(null);
      this.copied.set(true);
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.copied.set(false), 2500);
      return;
    }
    this.manual.set(text);
    afterNextRender(
      () => {
        const box = this.manualBox()?.nativeElement;
        box?.focus();
        box?.select();
      },
      { injector: this.injector },
    );
  }

  private async writeClipboard(text: string): Promise<boolean> {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }

  /** Older route that still works where the async clipboard is blocked (embedded browsers, http). */
  private execCopy(text: string): boolean {
    const active = this.document.activeElement as HTMLElement | null;
    const area = this.document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    this.document.body.appendChild(area);
    area.select();
    let ok = false;
    try {
      ok = this.document.execCommand('copy');
    } catch {
      ok = false;
    }
    area.remove();
    active?.focus();
    return ok;
  }
}
