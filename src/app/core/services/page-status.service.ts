import { Service, inject, signal } from '@angular/core';
import { Observable, catchError, of, tap } from 'rxjs';

/**
 * Whether the current page's data failed to load for a reason other than "not found"
 * (API or database down). The not-found view reads it to say "back soon" with a 503 instead
 * of a misleading 404, so search engines retry later rather than dropping the page.
 */
@Service()
export class PageStatus {
  readonly unavailable = signal(false);
}

/** Resolver helper: errors become null (the page's fallback view) and flag the page as unavailable. */
export function orUnavailable<T>(source: Observable<T>): Observable<T | null> {
  const status = inject(PageStatus);
  return source.pipe(
    tap(() => status.unavailable.set(false)),
    catchError(() => {
      status.unavailable.set(true);
      return of(null);
    }),
  );
}
