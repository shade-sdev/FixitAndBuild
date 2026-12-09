import { DOCUMENT } from '@angular/common';
import { Service, effect, inject, untracked } from '@angular/core';

import { ConsentService } from './consent.service';

/** Vercel serves these on every deployment once Web Analytics / Speed Insights are enabled in the project. */
const SCRIPTS = ['/_vercel/insights/script.js', '/_vercel/speed-insights/script.js'];

/**
 * Visitor analytics and real-user Core Web Vitals (Vercel Web Analytics and Speed Insights). Both are
 * cookie-free, but they still only load after the reader allows analytics in the cookie banner, and
 * never on localhost. Page changes inside the app are picked up by the scripts themselves.
 */
@Service()
export class AnalyticsService {
  private readonly document = inject(DOCUMENT);
  private loaded = false;

  constructor() {
    const consent = inject(ConsentService);
    effect(() => {
      if (!consent.choices()?.analytics) return;
      untracked(() => this.load());
    });
  }

  private load(): void {
    const host = this.document.location?.hostname ?? '';
    if (this.loaded || !host || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(host)) return;
    this.loaded = true;
    for (const src of SCRIPTS) {
      const script = this.document.createElement('script');
      script.src = src;
      script.defer = true;
      this.document.head.appendChild(script);
    }
  }
}
