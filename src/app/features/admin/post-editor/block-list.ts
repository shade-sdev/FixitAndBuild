import { DOCUMENT, NgTemplateOutlet } from '@angular/common';
import { Component, Injector, afterNextRender, computed, inject, model, signal } from '@angular/core';

import { Block } from '../../../core/models/content';
import { stripInline } from '../../../core/content/inline-markdown';
import { Icon } from '../../../shared/components/icon/icon';
import { BLOCK_KIND, BLOCK_KINDS, BlockKind, EditorBlock, withKey } from './block-catalog';
import { BlockForm } from './block-form';

/** The post body as a list of editable blocks, with an insert menu between any two. */
@Component({
  selector: 'app-block-list',
  imports: [Icon, BlockForm, NgTemplateOutlet],
  templateUrl: './block-list.html',
  host: { class: 'block' },
})
export class BlockList {
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);

  readonly items = model.required<EditorBlock[]>();

  protected readonly kinds = BLOCK_KIND;
  /** Index where the insert menu is open (items.length = at the end). */
  protected readonly insertAt = signal<number | null>(null);
  protected readonly filter = signal('');
  protected readonly collapsed = signal<ReadonlySet<number>>(new Set());
  protected readonly menu = computed(() => {
    const q = this.filter().trim().toLowerCase();
    return q ? BLOCK_KINDS.filter((k) => k.label.toLowerCase().includes(q) || k.hint.toLowerCase().includes(q)) : BLOCK_KINDS;
  });

  protected openMenu(at: number): void {
    this.filter.set('');
    this.insertAt.set(this.insertAt() === at ? null : at);
    if (this.insertAt() !== null) this.focus('block-menu-search');
  }

  protected closeMenu(returnTo?: string): void {
    const at = this.insertAt();
    this.insertAt.set(null);
    this.focus(returnTo ?? `insert-${at}`);
  }

  protected insert(kind: BlockKind): void {
    const at = this.insertAt() ?? this.items().length;
    const item = withKey(kind.create());
    this.items.update((list) => [...list.slice(0, at), item, ...list.slice(at)]);
    this.insertAt.set(null);
    this.afterRender(() => {
      const card = this.document.getElementById(`blk-${item.key}`);
      const field =
        card?.querySelector<HTMLElement>('app-block-form :is(input:not([type=checkbox]), textarea)') ??
        card?.querySelector<HTMLElement>('app-block-form :is(select, button)');
      (field ?? card)?.focus();
    });
  }

  protected update(key: number, block: Block): void {
    this.items.update((list) => list.map((i) => (i.key === key ? { key, block } : i)));
  }

  protected move(index: number, by: -1 | 1): void {
    const list = [...this.items()];
    const [item] = list.splice(index, 1);
    list.splice(index + by, 0, item!);
    this.items.set(list);
    // Moving a node blurs it; put focus back on the same button (or the other one at the ends).
    const target = index + by === 0 ? 'down' : index + by === list.length - 1 ? 'up' : by < 0 ? 'up' : 'down';
    this.focus(`blk-${item!.key}-${target}`);
  }

  protected duplicate(index: number): void {
    const copy = withKey(structuredClone(this.items()[index]!.block));
    this.items.update((list) => [...list.slice(0, index + 1), copy, ...list.slice(index + 1)]);
    this.focus(`blk-${copy.key}`);
  }

  protected remove(index: number): void {
    const list = this.items();
    const item = list[index]!;
    if (this.hasContent(item.block) && !confirm(`Delete this ${BLOCK_KIND[item.block.type].label.toLowerCase()} block?`)) return;
    const next = list[index + 1] ?? list[index - 1];
    this.items.set(list.filter((_, i) => i !== index));
    this.focus(next ? `blk-${next.key}` : `insert-${list.length - 1}`);
  }

  protected toggle(key: number): void {
    this.collapsed.update((s) => {
      const next = new Set(s);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  protected collapseAll(on: boolean): void {
    this.collapsed.set(on ? new Set(this.items().map((i) => i.key)) : new Set());
  }

  /** One line shown when a block is collapsed. */
  protected summary(block: Block): string {
    switch (block.type) {
      case 'paragraph':
      case 'callout':
        return stripInline(block.text);
      case 'heading':
      case 'quote':
        return block.text;
      case 'image':
        return block.image.alt || block.image.src;
      case 'gallery':
        return `${block.images.length} images`;
      case 'video':
        return block.title || block.url;
      case 'list':
      case 'checklist':
      case 'keyTakeaways':
        return block.items.filter(Boolean).join(' · ');
      case 'steps':
        return block.steps.map((s) => s.title).filter(Boolean).join(' · ');
      case 'table':
        return block.headers.join(' | ');
      case 'faq':
        return block.items.map((q) => q.question).filter(Boolean).join(' · ');
      case 'prosCons':
        return `${block.pros.filter(Boolean).length} pros, ${block.cons.filter(Boolean).length} cons`;
      case 'product':
        return block.name;
      case 'code':
        return block.filename ?? block.code.split('\n')[0] ?? '';
      default:
        return '';
    }
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  private hasContent(block: Block): boolean {
    return block.type !== 'divider' && block.type !== 'ad' && !!this.summary(block).trim();
  }

  private focus(id: string): void {
    this.afterRender(() => this.document.getElementById(id)?.focus());
  }

  private afterRender(fn: () => void): void {
    afterNextRender(fn, { injector: this.injector });
  }
}
