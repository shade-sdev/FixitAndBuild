import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';

import { StaffAuth } from '../services/staff-auth.service';

/** Adds the staff token to /api/admin calls; an expired or revoked session sends you to sign in. */
export const adminAuthInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/admin') || req.url === '/api/admin/login') return next(req);
  const auth = inject(StaffAuth);
  const token = auth.token();
  const request = token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(request).pipe(
    catchError((err: HttpErrorResponse) => {
      if (err.status === 401 && auth.token()) auth.logout('expired');
      return throwError(() => err);
    }),
  );
};
