import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';

import { BlogApi } from '../../../../core/services/blog-api.service';
import { ThemeService } from '../../../../core/services/theme.service';
import { SiteSettingsService } from '../../../../core/services/site-settings.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { BrandMark } from '../brand-mark';

/** Sticky, translucent site header. Shrinks after scrolling; on small screens the nav moves into a dialog. */
@Component({
  selector: 'app-site-header',
  imports: [RouterLink, RouterLinkActive, Icon, BrandMark],
  templateUrl: './site-header.html',
  host: {
    class: 'sticky top-0 z-40 block border-b border-outline-variant bg-surface/85 backdrop-blur-md',
    role: 'banner',
    '(window:scroll)': 'onScroll()',
  },
})
export class SiteHeader {
  private readonly router = inject(Router);
  protected readonly theme = inject(ThemeService);
  protected readonly categories = toSignal(inject(BlogApi).categories(), { initialValue: [] });
  protected readonly social = inject(SiteSettingsService).social;
  protected readonly compact = signal(false);

  private readonly menu = viewChild<ElementRef<HTMLDialogElement>>('menu');

  constructor() {
    // Close the menu after following one of its links.
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.closeMenu());
  }

  protected onScroll(): void {
    this.compact.set(window.scrollY > 24);
  }

  protected openMenu(): void {
    this.menu()?.nativeElement.showModal();
  }

  protected closeMenu(): void {
    // Only an open dialog needs closing (the server DOM doesn't implement close()).
    const dialog = this.menu()?.nativeElement;
    if (dialog?.hasAttribute('open')) dialog.close();
  }
}
