import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { PLATFORM_ID, Service, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';

import { Capability, LoginResponse, StaffUser, can } from '../models/admin';

const TOKEN_KEY = 'fib_admin_token';
const USER_KEY = 'fib_admin_user';

export type LogoutReason = 'manual' | 'expired';

/**
 * Backoffice session: the signed token from /api/admin/login, kept in localStorage so a reload keeps
 * you signed in. The admin area renders in the browser only (app.routes.server.ts), so the server
 * never needs it. Roles shown here only hide controls; the API enforces them.
 */
@Service()
export class StaffAuth {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  private readonly _token = signal<string | null>(null);
  private readonly _user = signal<StaffUser | null>(null);

  readonly token = this._token.asReadonly();
  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => !!this._token());
  readonly initials = computed(() =>
    (this._user()?.name ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join(''),
  );

  constructor() {
    if (!this.browser) return;
    const token = read(TOKEN_KEY);
    if (token && !isExpired(token)) {
      this._token.set(token);
      this._user.set(parseUser(read(USER_KEY)));
    } else if (token) {
      this.clear();
    }
  }

  can(capability: Capability): boolean {
    return can(this._user()?.role, capability);
  }

  login(email: string, password: string): Observable<LoginResponse> {
    return this.http.post<LoginResponse>('/api/admin/login', { email, password }).pipe(
      tap(({ token, user }) => {
        write(TOKEN_KEY, token);
        this._token.set(token);
        this.setUser(user);
      }),
    );
  }

  /** Re-reads your account: role or byline may have been changed by an admin. */
  refresh(): void {
    if (!this._token()) return;
    this.http.get<StaffUser>('/api/admin/me').subscribe({ next: (u) => this.setUser(u), error: () => undefined });
  }

  setUser(user: StaffUser): void {
    write(USER_KEY, JSON.stringify(user));
    this._user.set(user);
  }

  logout(reason: LogoutReason = 'manual'): void {
    this.clear();
    void this.router.navigate(['/admin/login'], reason === 'expired' ? { state: { expired: true } } : undefined);
  }

  private clear(): void {
    remove(TOKEN_KEY);
    remove(USER_KEY);
    this._token.set(null);
    this._user.set(null);
  }
}

// Storage can throw (private mode, blocked cookies): the session then just won't survive a reload.
function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* ignore */
  }
}
function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

function parseUser(raw: string | null): StaffUser | null {
  try {
    return raw ? (JSON.parse(raw) as StaffUser) : null;
  } catch {
    return null;
  }
}

/** Reads `exp` (epoch ms) from the token body. */
function isExpired(token: string): boolean {
  try {
    const body = token.split('.')[1]!.replace(/-/g, '+').replace(/_/g, '/');
    const payload = JSON.parse(atob(body)) as { exp?: unknown };
    return typeof payload.exp !== 'number' || payload.exp < Date.now();
  } catch {
    return true;
  }
}
