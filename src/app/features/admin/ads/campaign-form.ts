import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { FieldTree, FormField, FormRoot, form, maxLength, min, max, pattern, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';

import { AdCampaign, AdminCategory, Advertiser } from '../../../core/models/admin';
import { ImageRef } from '../../../core/models/content';
import { AD_FORMATS, AD_PLACEMENTS, AdCreative, AdFormat } from '../../../core/models/settings';
import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { AdCreativeView } from '../../../shared/components/ad-slot/ad-creative';
import { Icon } from '../../../shared/components/icon/icon';
import { ImageField } from '../post-editor/image-field';

interface CampaignModel {
  advertiserId: string;
  name: string;
  active: boolean;
  startsOn: string;
  endsOn: string;
  freqCap: number;
  weight: number;
  headline: string;
  body: string;
  cta: string;
  url: string;
}

const today = () => new Date().toISOString().slice(0, 10);

/** Create or edit a direct campaign, with a live preview of the ad in each booked placement. */
@Component({
  selector: 'app-campaign-form',
  imports: [FormRoot, FormField, Icon, ImageField, AdCreativeView],
  templateUrl: './campaign-form.html',
})
export class CampaignForm {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('formEl');

  /** null = new campaign. */
  readonly campaign = input<AdCampaign | null>(null);
  readonly advertisers = input.required<Advertiser[]>();
  readonly categories = input.required<AdminCategory[]>();
  readonly saved = output<AdCampaign[]>();
  readonly cancelled = output<void>();

  protected readonly formats = AD_FORMATS;
  protected readonly placementInfo = AD_PLACEMENTS;
  protected readonly serverError = signal<string | null>(null);
  protected readonly triedSubmit = signal(false);

  protected readonly placements = linkedSignal<AdFormat[]>(() => this.campaign()?.placements ?? ['rectangle']);
  protected readonly targets = linkedSignal<string[]>(() => this.campaign()?.categories ?? []);
  protected readonly image = linkedSignal<ImageRef | null>(() => this.campaign()?.creative.image ?? null);
  protected readonly previewFormat = linkedSignal<AdFormat>(() => this.placements()[0] ?? 'rectangle');

  protected readonly model = linkedSignal<CampaignModel>(() => {
    const c = this.campaign();
    return {
      advertiserId: c?.advertiserId ?? this.advertisers()[0]?.id ?? '',
      name: c?.name ?? '',
      active: c ? c.status === 'active' : true,
      startsOn: c?.startsOn ?? today(),
      endsOn: c?.endsOn ?? '',
      freqCap: c?.freqCap ?? 0,
      weight: c?.weight ?? 1,
      headline: c?.creative.headline ?? '',
      body: c?.creative.body ?? '',
      cta: c?.creative.cta ?? 'Learn more',
      url: c?.creative.url ?? '',
    };
  });

  protected readonly creative = computed<AdCreative>(() => {
    const m = this.model();
    return {
      headline: m.headline || 'Your headline',
      body: m.body,
      cta: m.cta || 'Learn more',
      url: /^https:\/\//.test(m.url) ? m.url : 'https://example.com',
      image: this.image(),
    };
  });
  protected readonly advertiserName = computed(
    () => this.advertisers().find((a) => a.id === this.model().advertiserId)?.name ?? 'Advertiser',
  );

  protected readonly campaignForm = form(
    this.model,
    (path) => {
      required(path.advertiserId, { message: 'Choose an advertiser.' });
      required(path.name, { message: 'Name the campaign.' });
      maxLength(path.name, 120, { message: 'Keep it under 120 characters.' });
      required(path.startsOn, { message: 'Choose a start date.' });
      validate(path.endsOn, ({ value, valueOf }) =>
        value() && value() < valueOf(path.startsOn) ? { kind: 'order', message: 'The end date must be on or after the start date.' } : undefined,
      );
      min(path.freqCap, 0, { message: 'Use 0 (no cap) or more.' });
      max(path.freqCap, 100, { message: 'At most 100 a day.' });
      min(path.weight, 1, { message: 'Use 1 or more.' });
      max(path.weight, 100, { message: 'At most 100.' });
      required(path.headline, { message: 'Write a headline.' });
      maxLength(path.headline, 70, { message: 'Keep the headline under 70 characters.' });
      maxLength(path.body, 160, { message: 'Keep the text under 160 characters.' });
      required(path.cta, { message: 'Write the button text.' });
      maxLength(path.cta, 30, { message: 'Keep it under 30 characters.' });
      required(path.url, { message: 'Enter where the ad links to.' });
      pattern(path.url, /^https:\/\/[^\s]+\.[^\s]+$/, { message: 'Use the full https:// link.' });
    },
    {
      submission: {
        action: async () => {
          this.triedSubmit.set(true);
          if (!this.placements().length) {
            this.focus(`camp-place-${this.formats[0]}`);
            return undefined;
          }
          const img = this.image();
          if (img && !img.alt.trim()) {
            this.focus('camp-img-alt');
            return undefined;
          }
          this.serverError.set(null);
          const m = this.model();
          try {
            const list = await firstValueFrom(
              this.api.saveCampaign(this.campaign()?.id ?? null, {
                advertiserId: m.advertiserId,
                name: m.name.trim(),
                status: m.active ? 'active' : 'paused',
                startsOn: m.startsOn,
                endsOn: m.endsOn || null,
                placements: this.placements(),
                categories: this.targets(),
                freqCap: Number(m.freqCap) || 0,
                weight: Number(m.weight) || 1,
                creative: { headline: m.headline.trim(), body: m.body.trim(), cta: m.cta.trim(), url: m.url.trim(), image: img },
              }),
            );
            this.toast.show(this.campaign() ? 'Campaign saved.' : 'Campaign created.', 'success');
            this.saved.emit(list);
          } catch (err) {
            this.serverError.set(adminError(err, 'The campaign couldn’t be saved.'));
            this.focus('camp-error');
          }
          return undefined;
        },
      },
    },
  );

  constructor() {
    this.focus('camp-advertiser');
  }

  protected togglePlacement(f: AdFormat, on: boolean): void {
    this.placements.update((list) => (on ? AD_FORMATS.filter((x) => x === f || list.includes(x)) : list.filter((x) => x !== f)));
  }

  protected toggleTarget(slug: string, on: boolean): void {
    this.targets.update((list) => (on ? [...list, slug] : list.filter((s) => s !== slug)));
  }

  protected setAdvertiser(event: Event): void {
    const advertiserId = (event.target as HTMLSelectElement).value;
    this.model.update((m) => ({ ...m, advertiserId }));
  }

  protected setPreview(event: Event): void {
    this.previewFormat.set((event.target as HTMLSelectElement).value as AdFormat);
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected focusFirstError(): void {
    this.triedSubmit.set(true);
    afterNextRender(() => this.formEl()?.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), {
      injector: this.injector,
    });
  }

  protected error(field: FieldTree<string> | FieldTree<number>): string | null {
    const state = field();
    return state.touched() && state.invalid() ? (state.errors()[0]?.message ?? null) : null;
  }

  private focus(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus(), { injector: this.injector });
  }
}
