import {
  Component,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { AdsService } from '../../../core/services/ads.service';
import { SiteSettingsService } from '../../../core/services/site-settings.service';
import { AdFormat, LiveCampaign } from '../../../core/models/settings';
import { Icon } from '../icon/icon';
import { AD_BOX, AdCreativeView } from './ad-creative';

const LABELS: Record<AdFormat, string> = {
  leaderboard: 'Banner advertisement',
  rectangle: 'Sidebar advertisement',
  halfpage: 'Large sidebar advertisement',
  'in-article': 'In-article advertisement',
  'in-feed': 'In-feed advertisement',
};

type Fill =
  | { kind: 'pending' }
  | { kind: 'direct'; campaign: LiveCampaign }
  | { kind: 'adsense'; client: string; slot: string }
  | { kind: 'house' };

/**
 * One ad placement. Server rendering reserves the space; the browser then fills it (AdsService
 * decides): a direct campaign, AdSense, or a house ad. Direct ads count a view when half the ad has
 * been on screen, and a click when followed.
 */
@Component({
  selector: 'app-ad-slot',
  imports: [Icon, RouterLink, AdCreativeView],
  templateUrl: './ad-slot.html',
  host: { class: 'block' },
})
export class AdSlot {
  private readonly ads = inject(AdsService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly site = inject(SiteSettingsService).settings;

  readonly format = input.required<AdFormat>();
  /** Distinguishes slots of the same format on one page (landmark names). */
  readonly position = input(0);

  protected readonly box = computed(() => AD_BOX[this.format()]);
  /** Landmark names must be unique on the page, so repeated formats get a number. */
  protected readonly label = computed(() => `${LABELS[this.format()]} ${this.position() + 1}`);
  protected readonly tall = computed(() => this.format() === 'rectangle' || this.format() === 'halfpage');

  /** undefined until the browser has picked; null = no direct campaign for this slot. */
  private readonly direct = signal<LiveCampaign | null | undefined>(undefined);
  private readonly insEl = viewChild<ElementRef<HTMLElement>>('ins');

  protected readonly fill = computed<Fill>(() => {
    const d = this.direct();
    if (d === undefined) return { kind: 'pending' };
    if (d) return { kind: 'direct', campaign: d };
    const client = this.ads.adsenseClient();
    const slot = this.ads.adsenseSlot(this.format());
    return client && slot ? { kind: 'adsense', client, slot } : { kind: 'house' };
  });

  constructor() {
    afterNextRender(() => {
      void this.ads.pick(this.format()).then((c) => this.direct.set(c));
    });

    // AdSense: load the script once, then ask it to fill this slot's <ins> when it appears.
    effect(() => {
      const f = this.fill();
      const ins = this.insEl()?.nativeElement;
      if (f.kind !== 'adsense' || !ins || ins.dataset['filled']) return;
      ins.dataset['filled'] = '1';
      untracked(() => {
        this.ads.loadAdSense(f.client);
        this.ads.fillAdSense();
      });
    });

    // Direct ads: one view when at least half the ad is on screen.
    effect((onCleanup) => {
      const f = this.fill();
      if (f.kind !== 'direct' || typeof IntersectionObserver === 'undefined') return;
      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            observer.disconnect();
            untracked(() => this.ads.recordView(f.campaign, this.format()));
          }
        },
        { threshold: 0.5 },
      );
      observer.observe(this.host.nativeElement);
      onCleanup(() => observer.disconnect());
    });
  }

  protected clicked(campaign: LiveCampaign): void {
    this.ads.recordClick(campaign, this.format());
  }
}
