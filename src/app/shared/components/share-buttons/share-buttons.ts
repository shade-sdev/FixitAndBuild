import { Component, computed, input, signal } from '@angular/core';

import { Icon } from '../icon/icon';
import { IconName } from '../icon/icons';

type Network = 'facebook' | 'x' | 'pinterest' | 'whatsapp' | 'linkedin';

interface ShareLink {
  network: Network;
  label: string;
  icon: IconName;
  href: string;
}

/**
 * Share links. Plain links (no SDKs, no tracking scripts) so they work in server-rendered HTML
 * and cost nothing in page weight. Copy link uses the Clipboard API.
 */
@Component({
  selector: 'app-share-buttons',
  imports: [Icon],
  templateUrl: './share-buttons.html',
})
export class ShareButtons {
  /** Absolute URL of the page being shared. */
  readonly url = input.required<string>();
  readonly title = input.required<string>();
  /** Absolute image URL (Pinterest needs one). */
  readonly image = input<string>();
  readonly layout = input<'row' | 'vertical' | 'large'>('row');
  readonly networks = input<Network[]>(['facebook', 'x', 'pinterest', 'whatsapp', 'linkedin']);

  protected readonly copied = signal(false);

  protected readonly links = computed<ShareLink[]>(() => {
    const url = encodeURIComponent(this.url());
    const text = encodeURIComponent(this.title());
    const media = encodeURIComponent(this.image() ?? '');
    const all: Record<Network, ShareLink> = {
      facebook: { network: 'facebook', label: 'Facebook', icon: 'facebook', href: `https://www.facebook.com/sharer/sharer.php?u=${url}` },
      x: { network: 'x', label: 'X', icon: 'x-brand', href: `https://x.com/intent/post?url=${url}&text=${text}` },
      pinterest: {
        network: 'pinterest',
        label: 'Pinterest',
        icon: 'pinterest',
        href: `https://pinterest.com/pin/create/button/?url=${url}&media=${media}&description=${text}`,
      },
      whatsapp: { network: 'whatsapp', label: 'WhatsApp', icon: 'whatsapp', href: `https://wa.me/?text=${text}%20${url}` },
      linkedin: { network: 'linkedin', label: 'LinkedIn', icon: 'linkedin', href: `https://www.linkedin.com/sharing/share-offsite/?url=${url}` },
    };
    return this.networks().map((n) => all[n]);
  });

  protected readonly facebook = computed(() => this.links().find((l) => l.network === 'facebook'));
  protected readonly others = computed(() => this.links().filter((l) => l.network !== 'facebook'));

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.url());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // Clipboard blocked: nothing to do; the address bar still has the URL.
    }
  }
}
