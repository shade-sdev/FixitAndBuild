import { Component, computed, input, output } from '@angular/core';

import { AdCreative as Creative, AdFormat } from '../../../core/models/settings';
import { Icon } from '../icon/icon';

/** Reserved box per format: the slot keeps this size whether or not an ad loads (no layout shift). */
export const AD_BOX: Record<AdFormat, string> = {
  leaderboard: 'h-[100px] w-[320px] md:h-[90px] md:w-[728px]',
  rectangle: 'h-[250px] w-[300px]',
  halfpage: 'h-[600px] w-[300px]',
  'in-article': 'h-[120px] w-full',
  'in-feed': 'h-[120px] w-full',
};

/** A direct campaign's ad, as readers see it. Also the live preview in the campaign editor. */
@Component({
  selector: 'app-ad-creative',
  imports: [Icon],
  templateUrl: './ad-creative.html',
  host: { class: 'contents' },
})
export class AdCreativeView {
  readonly creative = input.required<Creative>();
  readonly advertiser = input.required<string>();
  readonly format = input.required<AdFormat>();
  readonly followed = output<void>();

  protected readonly box = computed(() => AD_BOX[this.format()]);
  protected readonly tall = computed(() => this.format() === 'rectangle' || this.format() === 'halfpage');

  /** "https://www.example.com/x" → "example.com", shown on the ad so readers know where it goes. */
  protected domain(url: string): string {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }
}
