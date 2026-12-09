import { Component, computed, inject, input, signal } from '@angular/core';
import { FormField, FormRoot, email, form, required } from '@angular/forms/signals';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { BlogApi, apiErrorMessage } from '../../../core/services/blog-api.service';

let nextId = 0;

/**
 * Newsletter signup used in the sidebar card, the home-page band and the footer.
 * Saves the address in Supabase, then opens the confirmation page.
 */
@Component({
  selector: 'app-newsletter-form',
  imports: [FormRoot, FormField],
  templateUrl: './newsletter-form.html',
  host: { class: 'block' },
})
export class NewsletterForm {
  readonly variant = input<'card' | 'band' | 'inline'>('card');
  readonly buttonText = input('Subscribe free');
  /** Where the signup happened, for reporting (sidebar, footer, home…). */
  readonly source = input('');

  private readonly api = inject(BlogApi);
  private readonly router = inject(Router);

  protected readonly id = `newsletter-${nextId++}`;
  protected readonly serverError = signal<string | null>(null);
  protected readonly model = signal({ email: '' });
  protected readonly signup = form(
    this.model,
    (path) => {
      required(path.email, { message: 'Enter your email address.' });
      email(path.email, { message: 'Enter a valid email address, like you@example.com.' });
    },
    {
      submission: {
        action: async () => {
          this.serverError.set(null);
          try {
            await firstValueFrom(this.api.subscribe(this.model().email, this.source() || this.variant()));
            await this.router.navigateByUrl('/newsletter/confirmed');
          } catch (err) {
            this.serverError.set(apiErrorMessage(err, "We couldn't sign you up just now. Please try again."));
          }
          return undefined;
        },
      },
    },
  );

  protected readonly error = computed(() => {
    const field = this.signup.email();
    return field.touched() && field.invalid() ? (field.errors()[0]?.message ?? null) : this.serverError();
  });
}
