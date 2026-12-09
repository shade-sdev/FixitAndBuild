import { DOCUMENT, DatePipe } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FieldTree, FormField, FormRoot, form, maxLength, pattern, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';

import {
  AD_FORMATS,
  AD_PLACEMENTS,
  AdFormat,
  AdminSettings,
  DEFAULT_SETTINGS,
  SOCIAL_NETWORKS,
  SiteSettings,
  SocialLink,
  SocialNetwork,
} from '../../../core/models/settings';
import { SocialStatus } from '../../../core/models/admin';
import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { SiteSettingsService } from '../../../core/services/site-settings.service';
import { ToastService } from '../../../core/services/toast.service';
import { Icon } from '../../../shared/components/icon/icon';
import { MediaPicker } from '../shared/media-picker';

interface SettingsModel {
  name: string;
  tagline: string;
  description: string;
  newsletterName: string;
  logo: string;
  defaultShareImage: string;
  adsenseClient: string;
  slots: Record<AdFormat, string>;
  adsTxt: string;
  facebookPageId: string;
  /** A new Page token; empty keeps the saved one. */
  facebookToken: string;
}

const emptySlots = (): Record<AdFormat, string> =>
  Object.fromEntries(AD_FORMATS.map((f) => [f, ''])) as Record<AdFormat, string>;

function toModel(s: SiteSettings): SettingsModel {
  return {
    name: s.name,
    tagline: s.tagline,
    description: s.description,
    newsletterName: s.newsletterName,
    logo: s.logo,
    defaultShareImage: s.defaultShareImage,
    adsenseClient: s.adsense.client,
    slots: { ...emptySlots(), ...s.adsense.slots },
    adsTxt: s.adsTxt,
    facebookPageId: s.facebookPageId,
    facebookToken: '',
  };
}

/** Site identity, social profiles and integrations (AdSense, ads.txt, Facebook Page). Admins only. */
@Component({
  selector: 'app-admin-settings',
  imports: [DatePipe, FormRoot, FormField, Icon],
  templateUrl: './settings.html',
  host: { class: 'block' },
})
export class Settings {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly picker = inject(MediaPicker);
  private readonly site = inject(SiteSettingsService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('formEl');

  protected readonly formats = AD_FORMATS;
  protected readonly placements = AD_PLACEMENTS;
  protected readonly networks = Object.entries(SOCIAL_NETWORKS).map(([id, n]) => ({ id: id as SocialNetwork, ...n }));
  protected readonly defaults = DEFAULT_SETTINGS;

  protected readonly loaded = signal<AdminSettings | null>(null);
  /** Facebook and the Instagram account linked to the Page, as Meta sees them. */
  protected readonly connection = signal<SocialStatus | null>(null);
  protected readonly loadError = signal<string | null>(null);
  protected readonly serverError = signal<string | null>(null);
  protected readonly social = signal<SocialLink[]>([]);

  protected readonly model = signal<SettingsModel>(toModel(DEFAULT_SETTINGS));
  protected readonly settingsForm = form(
    this.model,
    (path) => {
      required(path.name, { message: 'Enter the site name.' });
      required(path.tagline, { message: 'Enter a tagline.' });
      required(path.description, { message: 'Enter a description.' });
      required(path.newsletterName, { message: 'Name the newsletter.' });
      maxLength(path.name, 80, { message: 'Keep the name under 80 characters.' });
      maxLength(path.newsletterName, 60, { message: 'Keep it under 60 characters.' });
      maxLength(path.tagline, 200, { message: 'Keep the tagline under 200 characters.' });
      maxLength(path.description, 300, { message: 'Keep the description under 300 characters.' });
      pattern(path.adsenseClient, /^(ca-pub-\d{10,20})?$/, { message: 'Use the publisher id from AdSense, like ca-pub-1234567890123456.' });
      for (const f of AD_FORMATS) {
        pattern(path.slots[f], /^(\d{6,20})?$/, { message: 'Ad unit ids are numbers, like 1234567890.' });
      }
      pattern(path.facebookPageId, /^(\d{5,30})?$/, { message: 'The Page id is a number (Page → About → Page transparency).' });
      pattern(path.facebookToken, /^([A-Za-z0-9_|-]{20,600})?$/, { message: 'That doesn’t look like a Page access token.' });
    },
    {
      submission: {
        action: async () => {
          const badLink = this.social().findIndex((s) => !this.validLink(s.url));
          if (badLink >= 0) {
            this.focus(`social-url-${badLink}`);
            return undefined;
          }
          await this.save();
          return undefined;
        },
      },
    },
  );

  constructor() {
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const data = await firstValueFrom(this.api.settings());
      this.apply(data);
    } catch (err) {
      this.loadError.set(adminError(err, 'The settings couldn’t be loaded.'));
    }
  }

  private apply(data: AdminSettings): void {
    this.loaded.set(data);
    this.connection.set(null);
    if (data.facebookConnected && data.settings.facebookPageId) {
      firstValueFrom(this.api.socialStatus()).then(
        (s) => this.connection.set(s),
        () => undefined,
      );
    }
    this.model.set(toModel(data.settings));
    this.social.set(data.settings.social.map((s) => ({ ...s })));
    this.settingsForm().reset();
  }

  private settingsFromModel(): SiteSettings {
    const m = this.model();
    const base = this.loaded()?.settings ?? DEFAULT_SETTINGS;
    const slots: Partial<Record<AdFormat, string>> = {};
    for (const f of AD_FORMATS) if (m.slots[f].trim()) slots[f] = m.slots[f].trim();
    return {
      ...base, // robots.txt and AI crawler settings live in the SEO center
      name: m.name.trim(),
      tagline: m.tagline.trim(),
      description: m.description.trim(),
      newsletterName: m.newsletterName.trim(),
      logo: m.logo,
      defaultShareImage: m.defaultShareImage,
      social: this.social().map((s) => ({ network: s.network, url: s.url.trim() })),
      adsense: { client: m.adsenseClient.trim(), slots },
      adsTxt: m.adsTxt,
      facebookPageId: m.facebookPageId.trim(),
    };
  }

  private async save(token?: string | null): Promise<void> {
    this.serverError.set(null);
    const typed = this.model().facebookToken.trim();
    try {
      const saved = await firstValueFrom(
        this.api.saveSettings({
          settings: this.settingsFromModel(),
          ...(token !== undefined ? { facebookToken: token } : typed ? { facebookToken: typed } : {}),
        }),
      );
      this.apply(saved);
      this.site.set(saved.settings);
      this.toast.show('Settings saved.', 'success');
    } catch (err) {
      this.serverError.set(adminError(err, 'The settings couldn’t be saved.'));
      this.focus('settings-error');
    }
  }

  protected async disconnectFacebook(): Promise<void> {
    if (!confirm('Remove the Facebook Page token? Queued Facebook posts will fail until you add a new one.')) return;
    await this.save(null);
    this.focus('settings-fb-token');
  }

  protected async choose(field: 'logo' | 'defaultShareImage'): Promise<void> {
    const image = await this.picker.open(field === 'logo' ? 'Choose a logo' : 'Choose the default share image');
    if (image) this.model.update((m) => ({ ...m, [field]: image.src }));
  }

  protected reset(field: 'logo' | 'defaultShareImage'): void {
    this.model.update((m) => ({ ...m, [field]: DEFAULT_SETTINGS[field] }));
  }

  // ── Social links ──

  protected addSocial(): void {
    const used = new Set(this.social().map((s) => s.network));
    const network = this.networks.find((n) => !used.has(n.id))?.id ?? 'facebook';
    this.social.update((list) => [...list, { network, url: '' }]);
    this.focus(`social-url-${this.social().length - 1}`);
  }

  protected removeSocial(index: number): void {
    this.social.update((list) => list.filter((_, i) => i !== index));
    this.focus(this.social().length ? `social-url-${Math.min(index, this.social().length - 1)}` : 'social-add');
  }

  protected setSocial(index: number, patch: Partial<SocialLink>): void {
    this.social.update((list) => list.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  protected setNetwork(index: number, event: Event): void {
    const network = this.value(event) as SocialNetwork;
    if (network in SOCIAL_NETWORKS) this.setSocial(index, { network });
  }

  protected validLink(url: string): boolean {
    return /^https:\/\/[^\s]+\.[^\s]+$/i.test(url.trim());
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLSelectElement).value;
  }

  // ── Form helpers ──

  protected focusFirstError(): void {
    afterNextRender(() => this.formEl()?.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), {
      injector: this.injector,
    });
  }

  protected error(field: FieldTree<string>): string | null {
    const state = field();
    return state.touched() && state.invalid() ? (state.errors()[0]?.message ?? null) : null;
  }

  private focus(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus(), { injector: this.injector });
  }
}
