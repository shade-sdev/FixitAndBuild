import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { StaffAuth } from '../../../core/services/staff-auth.service';
import { Icon } from '../../../shared/components/icon/icon';
import { SeoScore, StatusBadge } from '../shared/status-badge';

const CHART_W = 600;
const CHART_H = 160;

@Component({
  selector: 'app-admin-dashboard',
  imports: [RouterLink, DatePipe, DecimalPipe, Icon, StatusBadge, SeoScore],
  templateUrl: './dashboard.html',
  host: { class: 'block' },
})
export class Dashboard {
  private readonly api = inject(AdminApi);
  protected readonly auth = inject(StaffAuth);

  protected readonly data = rxResource({ stream: () => this.api.dashboard() });
  protected readonly error = computed(() => (this.data.error() ? adminError(this.data.error()) : null));
  protected readonly firstName = computed(() => this.auth.user()?.name.split(' ')[0] ?? '');

  protected readonly chartW = CHART_W;
  protected readonly chartH = CHART_H;

  /** Today vs yesterday, as a signed percentage (null when there's nothing to compare). */
  protected readonly todayChange = computed(() => {
    const d = this.data.value();
    if (!d || !d.viewsYesterday) return null;
    return Math.round(((d.viewsToday - d.viewsYesterday) / d.viewsYesterday) * 100);
  });

  protected readonly bars = computed(() => {
    const days = this.data.value()?.traffic ?? [];
    const max = Math.max(1, ...days.map((d) => d.views));
    const step = CHART_W / Math.max(1, days.length);
    return days.map((d, i) => {
      const h = Math.max(d.views ? 2 : 0, Math.round((d.views / max) * (CHART_H - 8)));
      return { x: i * step + 2, y: CHART_H - h, w: Math.max(2, step - 4), h, day: d.day, views: d.views };
    });
  });

  /** What the chart shows, for screen readers. */
  protected readonly chartSummary = computed(() => {
    const d = this.data.value();
    if (!d?.traffic.length) return '';
    const best = d.traffic.reduce((a, b) => (b.views > a.views ? b : a));
    return best.views
      ? `Daily views over the last 30 days: ${d.views30d.toLocaleString('en-US')} in total, highest on ${best.day} with ${best.views.toLocaleString('en-US')}.`
      : 'No views recorded in the last 30 days yet.';
  });

  protected readonly chartLabels = computed(() => {
    const days = this.data.value()?.traffic ?? [];
    return [0, 10, 20, days.length - 1].filter((i) => days[i]).map((i) => days[i]!.day);
  });
}
