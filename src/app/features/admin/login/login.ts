import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FieldTree, FormField, FormRoot, email, form, required } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { adminError } from '../../../core/services/admin-api.service';
import { StaffAuth } from '../../../core/services/staff-auth.service';
import { Icon } from '../../../shared/components/icon/icon';

interface LoginModel {
  email: string;
  password: string;
}

@Component({
  selector: 'app-admin-login',
  imports: [FormRoot, FormField, Icon, RouterLink],
  templateUrl: './login.html',
  host: { class: 'block' },
})
export class Login {
  private readonly auth = inject(StaffAuth);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('formEl');

  protected readonly showPassword = signal(false);
  protected readonly serverError = signal<string | null>(null);
  /** Set when the interceptor signed you out because the session ended. */
  protected readonly expired = !!this.router.currentNavigation()?.extras.state?.['expired'];

  protected readonly model = signal<LoginModel>({ email: '', password: '' });
  protected readonly login = form(
    this.model,
    (path) => {
      required(path.email, { message: 'Enter your email address.' });
      email(path.email, { message: 'Enter a valid email address.' });
      required(path.password, { message: 'Enter your password.' });
    },
    {
      submission: {
        action: async () => {
          this.serverError.set(null);
          try {
            const { email, password } = this.model();
            await firstValueFrom(this.auth.login(email.trim(), password));
            const next = this.route.snapshot.queryParamMap.get('next');
            await this.router.navigateByUrl(next?.startsWith('/admin') ? next : '/admin');
          } catch (err) {
            this.serverError.set(adminError(err, 'Sign-in failed. Try again.'));
            afterNextRender(() => this.document.getElementById('login-error')?.focus(), { injector: this.injector });
          }
          return undefined;
        },
      },
    },
  );

  protected focusFirstError(): void {
    afterNextRender(() => this.formEl()?.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), {
      injector: this.injector,
    });
  }

  protected error(field: FieldTree<string>): string | null {
    const state = field();
    return state.touched() && state.invalid() ? (state.errors()[0]?.message ?? null) : null;
  }
}
