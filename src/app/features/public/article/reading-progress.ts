import { Component, signal } from '@angular/core';

/** Thin accent bar fixed to the top of the viewport showing how far through the page the reader is. */
@Component({
  selector: 'app-reading-progress',
  template: `<div class="h-full origin-left bg-accent" [style.transform]="'scaleX(' + progress() + ')'"></div>`,
  host: {
    class: 'pointer-events-none fixed inset-x-0 top-0 z-50 block h-1',
    'aria-hidden': 'true',
    '(window:scroll)': 'update()',
    '(window:resize)': 'update()',
  },
})
export class ReadingProgress {
  protected readonly progress = signal(0);

  protected update(): void {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    this.progress.set(max > 0 ? Math.min(1, window.scrollY / max) : 0);
  }
}
