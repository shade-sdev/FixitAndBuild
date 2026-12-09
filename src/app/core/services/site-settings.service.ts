import { HttpClient } from '@angular/common/http';
import { Service, computed, inject, signal } from '@angular/core';
import { catchError, firstValueFrom, of, timeout } from 'rxjs';

import { DEFAULT_SETTINGS, SOCIAL_NETWORKS, SiteSettings, normalizeSettings } from '../models/settings';

/**
 * Site name, tagline, logo, social links and ad settings, edited on the Settings page.
 * Loaded once before the first page renders (app initializer); the server-rendered response is
 * reused by the browser (HTTP transfer cache). Defaults keep the site working if it can't load.
 */
@Service()
export class SiteSettingsService {
  private readonly http = inject(HttpClient);
  private readonly state = signal<SiteSettings>(DEFAULT_SETTINGS);

  readonly settings = this.state.asReadonly();
  /** Social links with their icon and label. */
  readonly social = computed(() =>
    this.settings().social.map((s) => ({ ...s, label: SOCIAL_NETWORKS[s.network].label, icon: SOCIAL_NETWORKS[s.network].icon })),
  );

  load(): Promise<void> {
    return firstValueFrom(
      this.http.get<SiteSettings>('/api/blog/settings').pipe(
        timeout(4000),
        catchError(() => of(DEFAULT_SETTINGS)),
      ),
    ).then((s) => this.state.set(normalizeSettings(s)));
  }

  /** After the Settings page saves: the open app shows the change at once. */
  set(settings: SiteSettings): void {
    this.state.set(settings);
  }
}
