import { DOCUMENT } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, inject, input, linkedSignal, signal, viewChild } from '@angular/core';
import { FieldTree, FormField, FormRoot, email, form, maxLength, minLength, required } from '@angular/forms/signals';
import { firstValueFrom } from 'rxjs';

import { ContactTopic } from '../../../core/models/api';
import { BlogApi, apiErrorMessage } from '../../../core/services/blog-api.service';
import { Icon } from '../icon/icon';

interface ContactModel {
  name: string;
  email: string;
  topic: ContactTopic;
  company: string;
  message: string;
  website: string;
}

const TOPICS: { value: ContactTopic; label: string }[] = [
  { value: 'general', label: 'General question' },
  { value: 'correction', label: 'Editorial feedback or correction' },
  { value: 'pitch', label: 'Pitch a repair guide' },
  { value: 'advertising', label: 'Advertising and sponsorships' },
  { value: 'press', label: 'Press' },
];

/** Contact / advertising enquiry form. Messages land in Supabase (contact_messages). */
@Component({
  selector: 'app-contact-form',
  imports: [FormRoot, FormField, Icon],
  templateUrl: './contact-form.html',
  host: { class: 'block' },
})
export class ContactForm {
  private readonly api = inject(BlogApi);
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);
  private readonly formEl = viewChild<ElementRef<HTMLFormElement>>('formEl');

  /** Pre-selected subject (the advertise page uses "advertising"). */
  readonly topic = input<ContactTopic>('general');
  /** Shows the company field (advertisers). */
  readonly showCompany = input(false);
  readonly submitText = input('Send message');

  protected readonly topics = TOPICS;
  protected readonly sent = signal(false);
  protected readonly serverError = signal<string | null>(null);

  protected readonly model = linkedSignal<ContactModel>(() => ({
    name: '',
    email: '',
    topic: this.topic(),
    company: '',
    message: '',
    website: '',
  }));

  protected readonly contact = form(
    this.model,
    (path) => {
      required(path.name, { message: 'Enter your name.' });
      maxLength(path.name, 120, { message: 'Keep your name under 120 characters.' });
      required(path.email, { message: 'Enter your email address.' });
      email(path.email, { message: 'Enter a valid email address, like you@example.com.' });
      required(path.message, { message: 'Write your message.' });
      minLength(path.message, 10, { message: 'Write at least 10 characters.' });
      maxLength(path.message, 5000, { message: 'Keep your message under 5,000 characters.' });
    },
    {
      submission: {
        action: async () => {
          this.serverError.set(null);
          try {
            await firstValueFrom(this.api.contact(this.model()));
            this.sent.set(true);
            // The form is replaced by the confirmation; keep keyboard and screen-reader users there.
            afterNextRender(() => this.document.getElementById('contact-sent')?.focus(), { injector: this.injector });
          } catch (err) {
            this.serverError.set(apiErrorMessage(err, "We couldn't send your message. Please try again in a moment."));
          }
          return undefined;
        },
      },
    },
  );

  /** After a submit attempt, move focus to the first field that needs fixing. */
  protected focusFirstError(): void {
    afterNextRender(() => this.formEl()?.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(), {
      injector: this.injector,
    });
  }

  /** First error of a field once the reader has left it (or tried to submit). */
  protected error(field: FieldTree<string>): string | null {
    const state = field();
    return state.touched() && state.invalid() ? (state.errors()[0]?.message ?? null) : null;
  }
}
