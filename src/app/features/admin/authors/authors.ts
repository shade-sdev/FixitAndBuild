import { DOCUMENT } from '@angular/common';
import {
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  inject,
  linkedSignal,
  signal,
  viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import {
  FieldTree,
  FormField,
  FormRoot,
  form,
  maxLength,
  pattern,
  required,
} from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';

import { SLUG_PATTERN } from '../../../core/content/post-rules';
import { slugify } from '../../../core/content/post-layout';
import { AdminAuthor, AdminAuthorInput, AuthorNetwork } from '../../../core/models/admin';
import { ImageRef } from '../../../core/models/content';
import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { Icon } from '../../../shared/components/icon/icon';
import { ImageField } from '../post-editor/image-field';

interface AuthorModel {
  name: string;
  slug: string;
  role: string;
  bio: string;
  social: Record<AuthorNetwork, string>;
}

const NETWORKS: { key: AuthorNetwork; label: string }[] = [
  { key: 'website', label: 'Website' },
  { key: 'x', label: 'X' },
  { key: 'facebook', label: 'Facebook' },
  { key: 'instagram', label: 'Instagram' },
  { key: 'linkedin', label: 'LinkedIn' },
  { key: 'youtube', label: 'YouTube' },
];

const blankSocial = (): Record<AuthorNetwork, string> => ({
  x: '',
  facebook: '',
  instagram: '',
  linkedin: '',
  youtube: '',
  website: '',
});

const blankAuthor = (): AuthorModel => ({
  name: '',
  slug: '',
  role: '',
  bio: '',
  social: blankSocial(),
});

@Component({
  selector: 'app-admin-authors',
  imports: [FormRoot, FormField, Icon, ImageField],
  templateUrl: './authors.html',
  host: { class: 'block' },
})
export class Authors {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('formEl');

  protected readonly networks = NETWORKS;
  private readonly loaded = rxResource({ stream: () => this.api.authors() });
  protected readonly authors = linkedSignal(() => this.loaded.value() ?? []);
  protected readonly editing = signal<string | null>(null);
  protected readonly avatar = signal<ImageRef | null | undefined>(null);
  protected readonly serverError = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly model = signal<AuthorModel>(blankAuthor());
  private slugTouched = false;

  protected readonly authorForm = form(
    this.model,
    (path) => {
      required(path.name, { message: 'Enter a name.' });
      required(path.slug, { message: 'Enter a URL slug.' });
      pattern(path.slug, SLUG_PATTERN, { message: 'Use lowercase letters, numbers and hyphens.' });
      maxLength(path.name, 80, { message: 'Keep the name under 80 characters.' });
      maxLength(path.slug, 80, { message: 'Keep the slug under 80 characters.' });
      maxLength(path.role, 120, { message: 'Keep the role under 120 characters.' });
      maxLength(path.bio, 2000, { message: 'Keep the bio under 2,000 characters.' });
      for (const network of NETWORKS) {
        maxLength(path.social[network.key], 500, {
          message: 'Keep the link under 500 characters.',
        });
        pattern(path.social[network.key], /^(https?:\/\/[^\s]+)?$/, {
          message: 'Use a full http:// or https:// URL.',
        });
      }
    },
    {
      submission: {
        action: async () => {
          this.serverError.set(null);
          const avatar = this.avatar() ?? null;
          if (avatar && !avatar.alt.trim()) {
            this.serverError.set('Add alt text to the portrait image.');
            this.focus('author-avatar-alt');
            return undefined;
          }

          const id = this.editing();
          const model = this.model();
          const input: AdminAuthorInput = {
            ...model,
            name: model.name.trim(),
            slug: model.slug.trim(),
            role: model.role.trim(),
            bio: model.bio.trim(),
            avatar,
          };
          try {
            this.authors.set(await firstValueFrom(this.api.saveAuthor(id || null, input)));
            this.toast.show(id ? 'Author profile saved.' : 'Author profile added.', 'success');
            this.editing.set(null);
            this.focus(id ? `author-edit-${id}` : 'author-new');
          } catch (err) {
            this.serverError.set(adminError(err, 'The author profile couldn’t be saved.'));
            this.focus('author-error');
          }
          return undefined;
        },
      },
    },
  );

  protected openNew(): void {
    this.serverError.set(null);
    this.slugTouched = false;
    this.model.set(blankAuthor());
    this.avatar.set(null);
    this.authorForm().reset();
    this.editing.set('');
    this.focus('author-name');
  }

  protected edit(author: AdminAuthor): void {
    this.serverError.set(null);
    this.slugTouched = true;
    this.model.set({
      name: author.name,
      slug: author.slug,
      role: author.role,
      bio: author.bio,
      social: { ...blankSocial(), ...author.social },
    });
    this.avatar.set(author.avatar);
    this.authorForm().reset();
    this.editing.set(author.id);
    this.focus('author-name');
  }

  protected cancel(): void {
    const id = this.editing();
    this.editing.set(null);
    this.focus(id ? `author-edit-${id}` : 'author-new');
  }

  protected nameChanged(): void {
    if (!this.slugTouched) this.model.update((model) => ({ ...model, slug: slugify(model.name) }));
  }

  protected slugEdited(): void {
    this.slugTouched = true;
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected focusFirstError(): void {
    afterNextRender(
      () =>
        this.formEl()?.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      {
        injector: this.injector,
      },
    );
  }

  protected error(field: FieldTree<string>): string | null {
    const state = field();
    return state.touched() && state.invalid() ? (state.errors()[0]?.message ?? null) : null;
  }

  protected async remove(author: AdminAuthor): Promise<void> {
    if (!confirm(`Delete ${author.name}’s profile? This can’t be undone.`)) return;
    this.busy.set(true);
    try {
      this.authors.set(await firstValueFrom(this.api.deleteAuthor(author.id)));
      this.toast.show(`${author.name}’s profile was deleted.`, 'success');
      this.focus('author-new');
    } catch (err) {
      this.toast.show(adminError(err, 'The author profile couldn’t be deleted.'), 'error');
    } finally {
      this.busy.set(false);
    }
  }

  private focus(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus(), { injector: this.injector });
  }
}
