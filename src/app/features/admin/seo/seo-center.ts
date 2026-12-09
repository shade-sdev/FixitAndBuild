import { DOCUMENT, DatePipe } from '@angular/common';
import { Component, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { FieldTree, FormField, FormRoot, form, required, validate } from '@angular/forms/signals';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { robotsProblems, robotsTxt } from '../../../core/content/robots';
import { Redirect, SeoIssue, SeoIssueLevel } from '../../../core/models/admin';
import { AdminApi, adminError } from '../../../core/services/admin-api.service';
import { ToastService } from '../../../core/services/toast.service';
import { Icon } from '../../../shared/components/icon/icon';
import { AdminTab, AdminTabs } from '../shared/admin-tabs';

interface RedirectModel {
  from: string;
  to: string;
  permanent: boolean;
}

const BLANK: RedirectModel = { from: '', to: '', permanent: true };
const LEVEL_LABELS: Record<SeoIssueLevel, string> = { error: 'Errors', warning: 'Warnings', notice: 'Notices' };

/** Site-wide SEO issues, redirects and robots.txt. Editors and admins. */
@Component({
  selector: 'app-seo-center',
  imports: [DatePipe, RouterLink, FormRoot, FormField, Icon, AdminTabs],
  templateUrl: './seo-center.html',
  host: { class: 'block' },
})
export class SeoCenter {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);
  private readonly redirectFormEl = viewChild<ElementRef<HTMLFormElement>>('redirectFormEl');

  protected readonly tab = signal('issues');
  protected readonly audit = rxResource({ stream: () => this.api.seoAudit() });
  protected readonly redirects = rxResource({ stream: () => this.api.redirects() });

  protected readonly tabs = computed<AdminTab[]>(() => [
    { id: 'issues', label: 'Issues', badge: this.audit.value()?.issues.filter((i) => i.level === 'error').length ?? null },
    { id: 'redirects', label: 'Redirects', badge: this.redirects.value()?.length ?? null },
    { id: 'robots', label: 'robots.txt' },
  ]);

  // ── Issues ──

  protected readonly levels: SeoIssueLevel[] = ['error', 'warning', 'notice'];
  protected readonly levelLabels = LEVEL_LABELS;
  protected readonly level = signal<SeoIssueLevel | 'all'>('all');
  protected count(level: SeoIssueLevel): number {
    return (this.audit.value()?.issues ?? []).filter((i) => i.level === level).length;
  }
  protected readonly shown = computed(() => {
    const issues = this.audit.value()?.issues ?? [];
    const level = this.level();
    return level === 'all' ? issues : issues.filter((i) => i.level === level);
  });

  protected brokenSlug(issue: SeoIssue): string | null {
    return issue.kind === 'broken-link' && issue.level === 'error' ? (issue.message.match(/\/posts\/([a-z0-9-]+)/)?.[1] ?? null) : null;
  }

  /** "Add a redirect" from a broken link: opens the form with the old address filled in. */
  protected redirectFrom(slug: string): void {
    this.tab.set('redirects');
    this.openNew({ ...BLANK, from: `/posts/${slug}` });
    this.focus('redirect-to');
  }

  // ── Redirects ──

  /** null = closed, '' = new, otherwise the id being edited. */
  protected readonly editing = signal<string | null>(null);
  protected readonly redirectError = signal<string | null>(null);
  protected readonly redirectModel = signal<RedirectModel>({ ...BLANK });
  protected readonly redirectForm = form(
    this.redirectModel,
    (path) => {
      required(path.from, { message: 'Enter the old address.' });
      validate(path.from, ({ value }) =>
        value() && !/^(\/|https?:\/\/)/.test(value().trim()) ? { kind: 'path', message: 'Start with / (a path on this site).' } : undefined,
      );
      required(path.to, { message: 'Enter where it should go.' });
      validate(path.to, ({ value }) =>
        value() && !/^(\/(?!\/)|https:\/\/)/.test(value().trim())
          ? { kind: 'target', message: 'Use a path on this site (/new-post) or a full https:// link.' }
          : undefined,
      );
    },
    {
      submission: {
        action: async () => {
          this.redirectError.set(null);
          const m = this.redirectModel();
          const id = this.editing();
          try {
            const list = await firstValueFrom(
              this.api.saveRedirect(id || null, { from: m.from.trim(), to: m.to.trim(), status: m.permanent ? 301 : 302 }),
            );
            this.redirects.set(list);
            this.toast.show(id ? 'Redirect updated.' : 'Redirect added.', 'success');
            this.editing.set(null);
            this.focus('new-redirect');
            if (this.audit.value()) this.audit.reload();
          } catch (err) {
            this.redirectError.set(adminError(err, 'The redirect couldn’t be saved.'));
            this.focus('redirect-error');
          }
          return undefined;
        },
      },
    },
  );

  protected openNew(model: RedirectModel = { ...BLANK }): void {
    this.redirectError.set(null);
    this.redirectModel.set(model);
    this.redirectForm().reset();
    this.editing.set('');
    this.focus('redirect-from');
  }

  protected edit(r: Redirect): void {
    this.redirectError.set(null);
    this.redirectModel.set({ from: r.from, to: r.to, permanent: r.status === 301 });
    this.redirectForm().reset();
    this.editing.set(r.id);
    this.focus('redirect-from');
  }

  protected cancel(): void {
    const id = this.editing();
    this.editing.set(null);
    this.focus(id ? `edit-redirect-${id}` : 'new-redirect');
  }

  protected async remove(r: Redirect): Promise<void> {
    if (!confirm(`Delete the redirect from ${r.from}? Visitors to that address will get “page not found”.`)) return;
    try {
      this.redirects.set(await firstValueFrom(this.api.deleteRedirect(r.id)));
      this.toast.show('Redirect deleted.', 'success');
      this.focus('new-redirect');
    } catch (err) {
      this.toast.show(adminError(err, 'The redirect couldn’t be deleted.'), 'error');
    }
  }

  // ── robots.txt ──

  protected readonly robots = rxResource({ stream: () => this.api.robots() });
  protected readonly robotsDraft = signal<{ robots: string; blockAiCrawlers: boolean } | null>(null);
  protected readonly robotsRules = computed(() => this.robotsDraft() ?? this.robots.value() ?? { robots: '', blockAiCrawlers: false });
  protected readonly robotsPreview = computed(() => robotsTxt(this.document.location.origin, this.robotsRules()));
  protected readonly robotsIssues = computed(() => {
    const rules = this.robotsRules().robots;
    const problems = robotsProblems(rules);
    if (/^\s*disallow:\s*\/\s*$/im.test(rules)) problems.unshift('“Disallow: /” hides the whole site from search engines.');
    return problems;
  });
  protected readonly savingRobots = signal(false);

  protected editRobots(patch: Partial<{ robots: string; blockAiCrawlers: boolean }>): void {
    this.robotsDraft.set({ ...this.robotsRules(), ...patch });
  }

  protected async saveRobots(): Promise<void> {
    this.savingRobots.set(true);
    try {
      const saved = await firstValueFrom(this.api.saveRobots(this.robotsRules()));
      this.robots.set(saved);
      this.robotsDraft.set(null);
      this.toast.show('robots.txt saved. Search engines pick it up on their next visit.', 'success');
    } catch (err) {
      this.toast.show(adminError(err, 'robots.txt couldn’t be saved.'), 'error');
    } finally {
      this.savingRobots.set(false);
    }
  }

  // ── Helpers ──

  protected value(event: Event): string {
    return (event.target as HTMLInputElement | HTMLTextAreaElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  protected focusFirstError(): void {
    afterNextRender(
      () => this.redirectFormEl()?.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus(),
      { injector: this.injector },
    );
  }

  protected error(field: FieldTree<string>): string | null {
    const state = field();
    return state.touched() && state.invalid() ? (state.errors()[0]?.message ?? null) : null;
  }

  private focus(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus(), { injector: this.injector });
  }
}
