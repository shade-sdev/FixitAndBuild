import { DOCUMENT, DatePipe } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, inject, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FieldTree, FormField, FormRoot, email, form, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';

import {
  AdminUserRow,
  PERMISSION_MATRIX,
  ROLE_LABELS,
  STAFF_ROLES,
  StaffRole,
  TempPassword,
} from '../../../core/models/admin';
import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { StaffAuth } from '../../../core/services/staff-auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { Icon } from '../../../shared/components/icon/icon';

interface UserModel {
  email: string;
  name: string;
  role: StaffRole;
  authorSlug: string;
  isBlocked: boolean;
}

const BLANK: UserModel = { email: '', name: '', role: 'author', authorSlug: '', isBlocked: false };

@Component({
  selector: 'app-admin-users',
  imports: [DatePipe, FormRoot, FormField, Icon],
  templateUrl: './users.html',
  host: { class: 'block' },
})
export class Users {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('formEl');
  protected readonly auth = inject(StaffAuth);

  protected readonly roles = STAFF_ROLES;
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly matrix = PERMISSION_MATRIX;

  protected readonly users = rxResource({ stream: () => this.api.users() });
  protected readonly authors = rxResource({ stream: () => this.api.authors() });

  /** null = closed, '' = new user, otherwise the id being edited. */
  protected readonly editing = signal<string | null>(null);
  protected readonly issued = signal<TempPassword | null>(null);
  protected readonly serverError = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected readonly model = signal<UserModel>({ ...BLANK });
  protected readonly userForm = form(
    this.model,
    (path) => {
      required(path.name, { message: 'Enter a name.' });
      required(path.email, { message: 'Enter an email address.' });
      email(path.email, { message: 'Enter a valid email address.' });
    },
    {
      submission: {
        action: async () => {
          this.serverError.set(null);
          const id = this.editing();
          const m = this.model();
          const input = { ...m, email: m.email.trim(), name: m.name.trim(), authorSlug: m.authorSlug || null };
          try {
            if (id) {
              await firstValueFrom(this.api.updateUser(id, input));
              this.toast.show('User updated.', 'success');
            } else {
              this.issued.set(await firstValueFrom(this.api.createUser(input)));
              this.focus('issued');
            }
            this.editing.set(null);
            this.users.reload();
          } catch (err) {
            this.serverError.set(adminError(err, 'The user couldn’t be saved.'));
            this.focus('user-error');
          }
          return undefined;
        },
      },
    },
  );

  protected openNew(): void {
    this.serverError.set(null);
    this.model.set({ ...BLANK });
    this.userForm().reset();
    this.editing.set('');
    this.focus('user-name');
  }

  protected edit(u: AdminUserRow): void {
    this.serverError.set(null);
    this.model.set({ email: u.email, name: u.name, role: u.role, authorSlug: u.authorSlug ?? '', isBlocked: u.isBlocked });
    this.userForm().reset();
    this.editing.set(u.id);
    this.focus('user-name');
  }

  protected cancel(): void {
    const id = this.editing();
    this.editing.set(null);
    this.focus(id ? `edit-${id}` : 'new-user');
  }

  protected async resetPassword(u: AdminUserRow): Promise<void> {
    if (!confirm(`Reset ${u.name}’s password? Their current password stops working at once.`)) return;
    await this.run(async () => {
      this.issued.set(await firstValueFrom(this.api.resetPassword(u.id)));
      this.focus('issued');
    }, 'The password couldn’t be reset.');
  }

  protected async remove(u: AdminUserRow): Promise<void> {
    if (!confirm(`Delete ${u.name}’s account? Their posts stay; they can no longer sign in. This can’t be undone.`)) return;
    await this.run(async () => {
      await firstValueFrom(this.api.deleteUser(u.id));
      this.toast.show(`${u.name}’s account was deleted.`, 'success');
      this.users.reload();
      this.focus('new-user');
    }, 'The user couldn’t be deleted.');
  }

  protected async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toast.show('Copied.', 'success');
    } catch {
      this.toast.show('Copy failed: select the password and copy it yourself.', 'error');
    }
  }

  protected dismissIssued(): void {
    this.issued.set(null);
    this.focus('new-user');
  }

  protected setRole(event: Event): void {
    const role = (event.target as HTMLSelectElement).value as StaffRole;
    this.model.update((m) => ({ ...m, role }));
  }

  protected setAuthor(event: Event): void {
    const authorSlug = (event.target as HTMLSelectElement).value;
    this.model.update((m) => ({ ...m, authorSlug }));
  }

  protected focusFirstError(): void {
    afterNextRender(() => this.formEl()?.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), {
      injector: this.injector,
    });
  }

  protected error(field: FieldTree<string>): string | null {
    const state = field();
    return state.touched() && state.invalid() ? (state.errors()[0]?.message ?? null) : null;
  }

  private async run(fn: () => Promise<void>, fallback: string): Promise<void> {
    this.busy.set(true);
    try {
      await fn();
    } catch (err) {
      this.toast.show(adminError(err, fallback), 'error');
    } finally {
      this.busy.set(false);
    }
  }

  private focus(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus(), { injector: this.injector });
  }
}
