import { DOCUMENT } from '@angular/common';
import { Service, afterNextRender, inject, signal } from '@angular/core';

const STORAGE_KEY = 'fib-theme';

/**
 * Light / dark mode. The inline script in index.html applies the saved choice before first paint;
 * this service reads it back after hydration and keeps <html class="dark"> and storage in step.
 */
@Service()
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  readonly dark = signal(false);

  constructor() {
    afterNextRender(() => this.dark.set(this.document.documentElement.classList.contains('dark')));
  }

  toggle(): void {
    const dark = !this.dark();
    this.dark.set(dark);
    this.document.documentElement.classList.toggle('dark', dark);
    try {
      localStorage.setItem(STORAGE_KEY, dark ? 'dark' : 'light');
    } catch {
      // Storage blocked (private mode): the choice lasts for this page view only.
    }
  }
}
