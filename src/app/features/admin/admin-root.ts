import { Component, DestroyRef, inject } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { RouterOutlet } from '@angular/router';

import { ToastRegion } from './shared/toast-region';

/** Wraps every /admin page: keeps the backoffice out of search engines and hosts the toast region. */
@Component({
  selector: 'app-admin-root',
  imports: [RouterOutlet, ToastRegion],
  template: `<router-outlet /><app-toast-region />`,
})
export class AdminRoot {
  constructor() {
    const meta = inject(Meta);
    meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    inject(DestroyRef).onDestroy(() => meta.removeTag('name="robots"'));
  }
}
