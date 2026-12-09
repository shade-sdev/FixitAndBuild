import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { PLATFORM_ID, Service, computed, effect, inject, signal } from '@angular/core';
import { NavigationStart, Router } from '@angular/router';
import { catchError, filter, firstValueFrom, of, timeout } from 'rxjs';

import { eligible, pickCampaign, seenFor } from '../content/ad-pick';
import { AdFormat, LiveCampaign } from '../models/settings';
import { ConsentService } from './consent.service';
import { SiteSettingsService } from './site-settings.service';

const SEEN_KEY = 'fib-ads-seen';

interface AdsByGoogle extends Array<object> {
  requestNonPersonalizedAds?: number;
}

type AdWindow = Window & { adsbygoogle?: AdsByGoogle; dataLayer?: unknown[] };

/**
 * Decides what fills each ad slot, in the reader's browser (server rendering only reserves the space):
 *   1. a direct campaign booked for the placement (and this page's category), under its frequency cap;
 *   2. otherwise Google AdSense, if set up in Settings, once the reader has answered the cookie banner
 *      (personalised only with advertising consent; consent mode v2 signals are sent either way);
 *   3. otherwise a house ad for the Advertise page.
 */
@Service()
export class AdsService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private readonly consent = inject(ConsentService);
  private readonly site = inject(SiteSettingsService).settings;
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  /** Category slug of the page being read, for targeted campaigns. Set by article and category pages. */
  readonly category = signal<string | null>(null);

  private live?: Promise<LiveCampaign[]>;
  private readonly onPage = new Set<string>();
  private adsenseLoaded = false;

  /** AdSense publisher id when it may run now: configured, and the reader has made a cookie choice. */
  readonly adsenseClient = computed(() => {
    const client = this.site().adsense.client;
    return client && this.consent.choices() ? client : null;
  });

  constructor() {
    if (!this.browser) return;
    inject(Router)
      .events.pipe(filter((e) => e instanceof NavigationStart))
      .subscribe(() => {
        this.onPage.clear();
        this.category.set(null);
      });
    // Consent mode v2: tell Google tags what the reader allowed, and update it when they change it.
    effect(() => {
      const choices = this.consent.choices();
      if (choices && this.adsenseLoaded) this.sendConsent(choices.advertising);
    });
  }

  /** The campaign for one slot, or null for AdSense/house. Browser only. */
  async pick(format: AdFormat): Promise<LiveCampaign | null> {
    this.live ??= firstValueFrom(
      this.http.get<LiveCampaign[]>('/api/blog/ads').pipe(
        timeout(5000),
        catchError(() => of([])),
      ),
    );
    const campaigns = await this.live;
    const chosen = pickCampaign(eligible(campaigns, format, this.category(), this.seen().counts), this.onPage);
    if (chosen) this.onPage.add(chosen.id);
    return chosen;
  }

  /** AdSense unit id for a placement, when AdSense may run. */
  adsenseSlot(format: AdFormat): string | null {
    return this.adsenseClient() ? (this.site().adsense.slots[format] ?? null) : null;
  }

  /** Counts a view (ad half on screen) towards the report and the reader's frequency cap. */
  recordView(campaign: LiveCampaign, format: AdFormat): void {
    const seen = this.seen();
    seen.counts[campaign.id] = (seen.counts[campaign.id] ?? 0) + 1;
    // Remembered across pages only with advertising consent; otherwise caps last for this visit.
    this.memory = seen;
    if (this.consent.choices()?.advertising) {
      try {
        localStorage.setItem(SEEN_KEY, JSON.stringify(seen));
      } catch {
        // Storage blocked: the cap holds for this visit.
      }
    }
    this.beacon({ c: campaign.id, p: format, k: 'view' });
  }

  recordClick(campaign: LiveCampaign, format: AdFormat): void {
    this.beacon({ c: campaign.id, p: format, k: 'click' });
  }

  /** Loads the AdSense script once, with consent signals set first. */
  loadAdSense(client: string): void {
    if (!this.browser || this.adsenseLoaded) return;
    this.adsenseLoaded = true;
    const advertising = !!this.consent.choices()?.advertising;
    this.sendConsent(advertising, true);
    const w = this.document.defaultView as AdWindow;
    w.adsbygoogle = w.adsbygoogle ?? ([] as AdsByGoogle);
    w.adsbygoogle.requestNonPersonalizedAds = advertising ? 0 : 1;
    const script = this.document.createElement('script');
    script.async = true;
    script.crossOrigin = 'anonymous';
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(client)}`;
    this.document.head.appendChild(script);
  }

  /** Asks AdSense to fill one <ins class="adsbygoogle"> element. */
  fillAdSense(): void {
    const w = this.document.defaultView as AdWindow;
    try {
      (w.adsbygoogle = w.adsbygoogle ?? ([] as AdsByGoogle)).push({});
    } catch {
      // Ad blocker or script failure: the slot stays empty, keeping its space.
    }
  }

  private memory: { day: string; counts: Record<string, number> } | null = null;

  private seen(): { day: string; counts: Record<string, number> } {
    const day = new Date().toISOString().slice(0, 10);
    if (!this.memory || this.memory.day !== day) {
      let stored: unknown = null;
      try {
        stored = JSON.parse(localStorage.getItem(SEEN_KEY) ?? 'null');
      } catch {
        // unreadable: start over
      }
      this.memory = seenFor(stored, day);
    }
    return this.memory;
  }

  private sendConsent(advertising: boolean, first = false): void {
    const w = this.document.defaultView as AdWindow;
    w.dataLayer = w.dataLayer ?? [];
    // gtag() pushes its `arguments` object; Google tags read that shape.
    const gtag = function (..._args: unknown[]) {
      // eslint-disable-next-line prefer-rest-params
      w.dataLayer!.push(arguments);
    };
    const state = advertising ? 'granted' : 'denied';
    if (first) {
      gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' });
    }
    gtag('consent', 'update', { ad_storage: state, ad_user_data: state, ad_personalization: state });
    if (w.adsbygoogle) w.adsbygoogle.requestNonPersonalizedAds = advertising ? 0 : 1;
  }

  private beacon(event: { c: string; p: AdFormat; k: 'view' | 'click' }): void {
    const body = JSON.stringify(event);
    try {
      if (navigator.sendBeacon?.('/api/blog/ad-event', new Blob([body], { type: 'application/json' }))) return;
    } catch {
      // fall back to fetch
    }
    void fetch('/api/blog/ad-event', { method: 'POST', body, headers: { 'content-type': 'application/json' }, keepalive: true }).catch(
      () => undefined,
    );
  }
}
