import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { FieldTree, FormField, FormRoot, form, minLength, required, validate } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';

import { ROLE_LABELS } from '../../../core/models/admin';
import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { StaffAuth } from '../../../core/services/staff-auth.service';
import { ToastService } from '../../../core/services/toast.service';

interface PasswordModel {
  current: string;
  next: string;
  confirm: string;
}

const MIN_PASSWORD = 10;

@Component({
  selector: 'app-admin-account',
  imports: [FormRoot, FormField],
  templateUrl: './account.html',
  host: { class: 'block' },
})
export class Account {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('formEl');
  protected readonly auth = inject(StaffAuth);
  protected readonly roles = ROLE_LABELS;
  protected readonly min = MIN_PASSWORD;

  protected readonly serverError = signal<string | null>(null);
  protected readonly model = signal<PasswordModel>({ current: '', next: '', confirm: '' });
  protected readonly pw = form(
    this.model,
    (path) => {
      required(path.current, { message: 'Enter your current password.' });
      required(path.next, { message: 'Choose a new password.' });
      minLength(path.next, MIN_PASSWORD, { message: `Use at least ${MIN_PASSWORD} characters.` });
      validate(path.confirm, ({ value, valueOf }) =>
        value() !== valueOf(path.next) ? { kind: 'mismatch', message: 'The two new passwords don’t match.' } : null,
      );
    },
    {
      submission: {
        action: async () => {
          this.serverError.set(null);
          try {
            const { current, next } = this.model();
            await firstValueFrom(this.api.changePassword(current, next));
            this.model.set({ current: '', next: '', confirm: '' });
            this.pw().reset();
            this.toast.show('Password changed.', 'success');
          } catch (err) {
            this.serverError.set(adminError(err, 'The password couldn’t be changed.'));
            afterNextRender(() => this.document.getElementById('pw-error')?.focus(), { injector: this.injector });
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
