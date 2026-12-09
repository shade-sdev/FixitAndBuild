import { Service, afterNextRender, computed, signal } from '@angular/core';

const STORAGE_KEY = 'fib-consent';

export interface ConsentChoices {
  analytics: boolean;
  advertising: boolean;
}

/**
 * Cookie consent (GDPR / Google consent mode). Nothing non-essential loads until the reader
 * has chosen; personalised AdSense ads (Phase 5) read `advertising` from here.
 */
@Service()
export class ConsentService {
  private readonly stored = signal<ConsentChoices | null>(null);
  /** False on the server and until storage has been read, so the banner never flashes for returning readers. */
  private readonly ready = signal(false);

  readonly choices = this.stored.asReadonly();
  readonly needsDecision = computed(() => this.ready() && this.stored() === null);

  constructor() {
    afterNextRender(() => {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) this.stored.set(JSON.parse(raw) as ConsentChoices);
      } catch {
        // Unreadable value: ask again.
      }
      this.ready.set(true);
    });
  }

  acceptAll(): void {
    this.save({ analytics: true, advertising: true });
  }

  rejectAll(): void {
    this.save({ analytics: false, advertising: false });
  }

  save(choices: ConsentChoices): void {
    this.stored.set(choices);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(choices));
    } catch {
      // Storage blocked: the choice lasts for this page view only.
    }
  }

  /** Reopens the banner (footer "Cookie settings" link). */
  reset(): void {
    this.stored.set(null);
  }
}
