import { inject } from '@angular/core';
import { CanActivateFn, CanDeactivateFn, Router } from '@angular/router';

import { Capability } from '../models/admin';
import { StaffAuth } from '../services/staff-auth.service';

/** Any signed-in staff member. */
export const staffGuard: CanActivateFn = (_route, state) => {
  const auth = inject(StaffAuth);
  return auth.isLoggedIn()
    ? true
    : inject(Router).createUrlTree(['/admin/login'], state.url !== '/admin' ? { queryParams: { next: state.url } } : {});
};

/** Keeps a signed-in user off the sign-in page. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(StaffAuth);
  return auth.isLoggedIn() ? inject(Router).createUrlTree(['/admin']) : true;
};

/** Pages only some roles may open; others land on the dashboard. */
export function capabilityGuard(capability: Capability): CanActivateFn {
  return () => {
    const auth = inject(StaffAuth);
    return auth.can(capability) ? true : inject(Router).createUrlTree(['/admin']);
  };
}

export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

/** Asks before leaving a page with unsaved edits (the browser's own dialog: keyboard and screen-reader friendly). */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (page) =>
  !page.hasUnsavedChanges() || confirm('You have unsaved changes. Leave this page and discard them?');
