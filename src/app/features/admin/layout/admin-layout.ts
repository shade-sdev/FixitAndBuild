import { DOCUMENT } from '@angular/common';
import { Component, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';

import { Capability, ROLE_LABELS } from '../../../core/models/admin';
import { StaffAuth } from '../../../core/services/staff-auth.service';
import { ThemeService } from '../../../core/services/theme.service';
import { Icon } from '../../../shared/components/icon/icon';
import { IconName } from '../../../shared/components/icon/icons';
import { MediaPickerHost } from '../shared/media-picker';

interface NavItem {
  label: string;
  link: string;
  icon: IconName;
  exact?: boolean;
  needs?: Capability;
}

const NAV: NavItem[] = [
  { label: 'Dashboard', link: '/admin', icon: 'layout-dashboard', exact: true },
  { label: 'Posts', link: '/admin/posts', icon: 'file-text' },
  { label: 'New post', link: '/admin/posts/new', icon: 'plus', exact: true },
  { label: 'AI Writer', link: '/admin/ai', icon: 'sparkles' },
  { label: 'Media library', link: '/admin/media', icon: 'images' },
  { label: 'Categories & tags', link: '/admin/taxonomy', icon: 'tags', needs: 'taxonomy.manage' },
  { label: 'Authors', link: '/admin/authors', icon: 'user', needs: 'taxonomy.manage' },
  { label: 'Users & roles', link: '/admin/users', icon: 'users', needs: 'users.manage' },
  { label: 'Social', link: '/admin/social', icon: 'share', needs: 'social.manage' },
  { label: 'Ads', link: '/admin/ads', icon: 'megaphone', needs: 'ads.manage' },
  { label: 'SEO center', link: '/admin/seo', icon: 'search-check', needs: 'seo.manage' },
  { label: 'Settings', link: '/admin/settings', icon: 'settings', needs: 'settings.manage' },
];

@Component({
  selector: 'app-admin-layout',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, Icon, MediaPickerHost],
  templateUrl: './admin-layout.html',
  host: { class: 'block' },
})
export class AdminLayout {
  protected readonly auth = inject(StaffAuth);
  protected readonly theme = inject(ThemeService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  protected readonly navOpen = signal(false);
  protected readonly accountOpen = signal(false);
  protected readonly roleLabel = computed(() => ROLE_LABELS[this.auth.user()?.role ?? 'author']);
  protected readonly nav = computed(() => NAV.filter((n) => !n.needs || this.auth.can(n.needs)));

  constructor() {
    // Role or byline may have changed since the last visit.
    this.auth.refresh();
    inject(Router)
      .events.pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.navOpen.set(false);
        this.accountOpen.set(false);
      });
  }

  /** Mobile slide-over: focus moves into it on open and back to the menu button on close. */
  protected openNav(): void {
    this.navOpen.set(true);
    afterNextRender(() => this.document.getElementById('admin-nav-close')?.focus(), { injector: this.injector });
  }

  protected closeNav(): void {
    if (!this.navOpen()) return;
    this.navOpen.set(false);
    afterNextRender(() => this.document.getElementById('admin-nav-open')?.focus(), { injector: this.injector });
  }

  protected closeAccount(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (!next || !(event.currentTarget as HTMLElement).contains(next)) this.accountOpen.set(false);
  }
}
