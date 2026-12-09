import { Component, input, signal } from '@angular/core';

import { CodeBlock as CodeBlockData } from '../../../../core/models/content';
import { Icon } from '../../../../shared/components/icon/icon';

@Component({
  selector: 'app-code-block',
  imports: [Icon],
  template: `
    @let c = block();
    <div class="overflow-hidden rounded-lg border border-code-border bg-code-bg text-code-text">
      <div class="flex items-center justify-between border-b border-code-border bg-code-bar px-4 py-1.5">
        <span class="font-mono text-mono-sm text-code-muted">{{ c.filename ?? c.language ?? 'Code' }}</span>
        <button type="button" (click)="copy()" class="inline-flex min-h-9 items-center gap-1 rounded-md px-2 text-label-sm hover:text-[#fb923c]">
          <app-icon [name]="copied() ? 'check' : 'copy'" class="size-3.5" />
          {{ copied() ? 'Copied' : 'Copy' }}
        </button>
      </div>
      <pre class="relative overflow-x-auto p-4 font-mono text-mono-sm leading-relaxed" tabindex="0"><code>{{ c.code }}</code></pre>
    </div>
  `,
})
export class CodeBlock {
  readonly block = input.required<CodeBlockData>();
  protected readonly copied = signal(false);

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.block().code);
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 2000);
    } catch {
      // Clipboard blocked: the code can still be selected by hand.
    }
  }
}
