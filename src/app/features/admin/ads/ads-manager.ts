import { DOCUMENT, DatePipe, DecimalPipe, PercentPipe } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FieldTree, FormField, FormRoot, email, form, maxLength, pattern, required } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AdCampaign, Advertiser, CAMPAIGN_STATE_LABELS, CampaignState } from '../../../core/models/admin';
import { AD_FORMATS, AD_PLACEMENTS, AdFormat } from '../../../core/models/settings';
import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { Icon } from '../../../shared/components/icon/icon';
import { AdminTab, AdminTabs } from '../shared/admin-tabs';
import { CampaignForm } from './campaign-form';

interface AdvertiserModel {
  name: string;
  contactName: string;
  contactEmail: string;
  website: string;
  notes: string;
}

const BLANK: AdvertiserModel = { name: '', contactName: '', contactEmail: '', website: '', notes: '' };
const CHART_W = 600;
const CHART_H = 160;

/** Direct ad sales: where ads go, campaigns, advertisers and their reports. Admins only. */
@Component({
  selector: 'app-ads-manager',
  imports: [RouterLink, DatePipe, DecimalPipe, PercentPipe, FormRoot, FormField, Icon, AdminTabs, CampaignForm],
  templateUrl: './ads-manager.html',
  host: { class: 'block' },
})
export class AdsManager {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly advFormEl = viewChild<ElementRef<HTMLFormElement>>('advFormEl');

  protected readonly tab = signal('placements');
  protected readonly formats = AD_FORMATS;
  protected readonly placementInfo = AD_PLACEMENTS;
  protected readonly stateLabels = CAMPAIGN_STATE_LABELS;

  protected readonly campaigns = rxResource({ stream: () => this.api.campaigns() });
  protected readonly advertisers = rxResource({ stream: () => this.api.advertisers() });
  protected readonly categories = rxResource({ stream: () => this.api.categories() });
  protected readonly settings = rxResource({ stream: () => this.api.settings() });

  protected readonly tabs = computed<AdminTab[]>(() => [
    { id: 'placements', label: 'Placements' },
    { id: 'campaigns', label: 'Campaigns', badge: this.campaigns.value()?.filter((c) => c.state === 'running').length ?? null },
    { id: 'advertisers', label: 'Advertisers', badge: this.advertisers.value()?.length ?? null },
    { id: 'report', label: 'Report' },
  ]);

  // ── Placements ──

  /** What fills each placement today. */
  protected readonly placementMap = computed(() => {
    const running = (this.campaigns.value() ?? []).filter((c) => c.state === 'running');
    const adsense = this.settings.value()?.settings.adsense;
    return AD_FORMATS.map((f) => ({
      format: f,
      ...AD_PLACEMENTS[f],
      campaigns: running.filter((c) => c.placements.includes(f)),
      adsense: !!adsense?.client && !!adsense.slots[f],
    }));
  });

  // ── Campaigns ──

  protected readonly campaignFilter = signal<CampaignState | 'all'>('all');
  protected readonly states: CampaignState[] = ['running', 'scheduled', 'paused', 'ended'];
  protected readonly shownCampaigns = computed(() => {
    const f = this.campaignFilter();
    const list = this.campaigns.value() ?? [];
    return f === 'all' ? list : list.filter((c) => c.state === f);
  });
  /** undefined = closed, null = new, otherwise the campaign being edited. */
  protected readonly editingCampaign = signal<AdCampaign | null | undefined>(undefined);

  protected newCampaign(): void {
    if (!this.advertisers.value()?.length) {
      this.tab.set('advertisers');
      this.openAdvertiser();
      this.toast.show('Add the advertiser first.', 'info');
      return;
    }
    this.editingCampaign.set(null);
  }

  protected campaignSaved(list: AdCampaign[]): void {
    const id = this.editingCampaign()?.id;
    this.campaigns.set(list);
    this.editingCampaign.set(undefined);
    this.advertisers.reload();
    this.focus(id ? `edit-camp-${id}` : 'new-campaign');
  }

  protected campaignCancelled(): void {
    const id = this.editingCampaign()?.id;
    this.editingCampaign.set(undefined);
    this.focus(id ? `edit-camp-${id}` : 'new-campaign');
  }

  protected async togglePause(c: AdCampaign): Promise<void> {
    const { id, advertiser: _a, state: _s, impressions: _i, clicks: _c, ...rest } = c;
    try {
      this.campaigns.set(await firstValueFrom(this.api.saveCampaign(id, { ...rest, status: c.status === 'active' ? 'paused' : 'active' })));
      this.toast.show(c.status === 'active' ? `“${c.name}” paused.` : `“${c.name}” is active again.`, 'success');
    } catch (err) {
      this.toast.show(adminError(err, 'The campaign couldn’t be changed.'), 'error');
    }
  }

  protected async deleteCampaign(c: AdCampaign): Promise<void> {
    if (!confirm(`Delete “${c.name}” and its statistics? This can’t be undone. (Pausing keeps them.)`)) return;
    try {
      this.campaigns.set(await firstValueFrom(this.api.deleteCampaign(c.id)));
      this.advertisers.reload();
      this.toast.show('Campaign deleted.', 'success');
      this.focus('new-campaign');
    } catch (err) {
      this.toast.show(adminError(err, 'The campaign couldn’t be deleted.'), 'error');
    }
  }

  protected ctr(impressions: number, clicks: number): number | null {
    return impressions ? clicks / impressions : null;
  }

  // ── Advertisers ──

  /** null = closed, '' = new, otherwise the id being edited. */
  protected readonly editingAdvertiser = signal<string | null>(null);
  protected readonly advError = signal<string | null>(null);
  protected readonly advModel = signal<AdvertiserModel>({ ...BLANK });
  protected readonly advForm = form(
    this.advModel,
    (path) => {
      required(path.name, { message: 'Enter the advertiser’s name.' });
      maxLength(path.name, 120, { message: 'Keep it under 120 characters.' });
      email(path.contactEmail, { message: 'Enter a valid email address.' });
      pattern(path.website, /^(https:\/\/[^\s]+\.[^\s]+)?$/, { message: 'Use the full https:// link.' });
      maxLength(path.notes, 2000, { message: 'Keep notes under 2,000 characters.' });
    },
    {
      submission: {
        action: async () => {
          this.advError.set(null);
          const id = this.editingAdvertiser();
          try {
            const list = await firstValueFrom(this.api.saveAdvertiser(id || null, { ...this.advModel(), name: this.advModel().name.trim() }));
            this.advertisers.set(list);
            this.toast.show(id ? 'Advertiser saved.' : 'Advertiser added.', 'success');
            this.editingAdvertiser.set(null);
            this.focus(id ? `edit-adv-${id}` : 'new-advertiser');
          } catch (err) {
            this.advError.set(adminError(err, 'The advertiser couldn’t be saved.'));
            this.focus('adv-error');
          }
          return undefined;
        },
      },
    },
  );

  protected openAdvertiser(a?: Advertiser): void {
    this.advError.set(null);
    this.advModel.set(a ? { name: a.name, contactName: a.contactName, contactEmail: a.contactEmail, website: a.website, notes: a.notes } : { ...BLANK });
    this.advForm().reset();
    this.editingAdvertiser.set(a?.id ?? '');
    this.focus('adv-name');
  }

  protected cancelAdvertiser(): void {
    const id = this.editingAdvertiser();
    this.editingAdvertiser.set(null);
    this.focus(id ? `edit-adv-${id}` : 'new-advertiser');
  }

  protected async deleteAdvertiser(a: Advertiser): Promise<void> {
    const extra = a.campaigns ? ` Its ${a.campaigns === 1 ? 'campaign and its statistics' : `${a.campaigns} campaigns and their statistics`} are deleted too.` : '';
    if (!confirm(`Delete ${a.name}?${extra} This can’t be undone.`)) return;
    try {
      this.advertisers.set(await firstValueFrom(this.api.deleteAdvertiser(a.id)));
      this.campaigns.reload();
      this.toast.show(`${a.name} deleted.`, 'success');
      this.focus('new-advertiser');
    } catch (err) {
      this.toast.show(adminError(err, 'The advertiser couldn’t be deleted.'), 'error');
    }
  }

  protected showReport(a: Advertiser): void {
    this.reportAdvertiser.set(a.id);
    this.tab.set('report');
    this.focus('report-advertiser');
  }

  // ── Report ──

  protected readonly reportDays = signal(30);
  protected readonly reportAdvertiser = signal<string | null>(null);
  protected readonly report = rxResource({
    params: () => ({ days: this.reportDays(), advertiser: this.reportAdvertiser() }),
    stream: ({ params }) => this.api.adReport(params.days, params.advertiser),
  });
  protected readonly reportName = computed(() => {
    const id = this.reportAdvertiser();
    return id ? (this.advertisers.value()?.find((a) => a.id === id)?.name ?? 'Advertiser') : 'All advertisers';
  });

  protected readonly chartW = CHART_W;
  protected readonly chartH = CHART_H;
  protected readonly bars = computed(() => {
    const days = this.report.value()?.byDay ?? [];
    const peak = Math.max(1, ...days.map((d) => d.impressions));
    const step = CHART_W / Math.max(1, days.length);
    return days.map((d, i) => {
      const h = Math.max(d.impressions ? 2 : 0, Math.round((d.impressions / peak) * (CHART_H - 8)));
      return { x: i * step + 1, y: CHART_H - h, w: Math.max(1, step - 2), h, ...d };
    });
  });
  protected readonly chartLabels = computed(() => {
    const days = this.report.value()?.byDay ?? [];
    const n = days.length;
    return [0, Math.floor(n / 3), Math.floor((2 * n) / 3), n - 1].filter((i, k, a) => days[i] && a.indexOf(i) === k).map((i) => days[i]!.day);
  });
  protected readonly chartSummary = computed(() => {
    const r = this.report.value();
    if (!r) return '';
    const best = r.byDay.reduce((a, b) => (b.impressions > a.impressions ? b : a), r.byDay[0]!);
    return r.totals.impressions
      ? `Daily views over the last ${r.days} days: ${r.totals.impressions.toLocaleString('en-US')} in total, most on ${best.day} with ${best.impressions.toLocaleString('en-US')}.`
      : `No ad views in the last ${r.days} days.`;
  });

  protected setReportDays(event: Event): void {
    this.reportDays.set(Number((event.target as HTMLSelectElement).value));
  }

  protected setReportAdvertiser(event: Event): void {
    this.reportAdvertiser.set((event.target as HTMLSelectElement).value || null);
  }

  /** Report as CSV, for sending to the advertiser. */
  protected downloadCsv(): void {
    const r = this.report.value();
    if (!r) return;
    const rows = [
      ['Campaign', 'Advertiser', 'Views', 'Clicks', 'CTR'],
      ...r.byCampaign.map((c) => [c.name, c.advertiser, c.impressions, c.clicks, c.impressions ? ((c.clicks / c.impressions) * 100).toFixed(2) + '%' : '']),
      [],
      ['Day', 'Views', 'Clicks'],
      ...r.byDay.map((d) => [d.day, d.impressions, d.clicks]),
    ];
    const csv = rows.map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    const a = this.document.createElement('a');
    a.href = url;
    a.download = `ad-report-${this.reportName().toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${r.from}-to-${r.to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  protected placementLabel(f: AdFormat): string {
    return AD_PLACEMENTS[f].label;
  }

  // ── Helpers ──

  protected focusFirstAdvError(): void {
    afterNextRender(() => this.advFormEl()?.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), {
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
