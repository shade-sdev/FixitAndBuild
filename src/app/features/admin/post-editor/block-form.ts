import { DOCUMENT } from '@angular/common';
import { Component, Injector, afterNextRender, inject, input, output } from '@angular/core';

import {
  Block,
  CalloutVariant,
  FaqBlock,
  GalleryBlock,
  ImageRef,
  StepsBlock,
  TableBlock,
} from '../../../core/models/content';
import { Icon } from '../../../shared/components/icon/icon';
import { ImageField } from './image-field';
import { ProductForm } from './product-form';

/** The fields of one block. Emits a new block object on every edit (the parent stores it by key). */
@Component({
  selector: 'app-block-form',
  imports: [Icon, ImageField, ProductForm],
  templateUrl: './block-form.html',
  host: { class: 'block' },
})
export class BlockForm {
  private readonly injector = inject(Injector);
  private readonly document = inject(DOCUMENT);

  readonly block = input.required<Block>();
  /** Unique id prefix for this block's inputs. */
  readonly uid = input.required<string>();
  readonly changed = output<Block>();

  protected readonly callouts: { value: CalloutVariant; label: string }[] = [
    { value: 'tip', label: 'Tip' },
    { value: 'note', label: 'Note' },
    { value: 'warning', label: 'Warning' },
    { value: 'danger', label: 'Danger' },
  ];

  protected patch(change: object): void {
    this.changed.emit({ ...this.block(), ...change } as Block);
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  protected checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  /** Items edited as one per line (lists, checklists, pros/cons). Blank lines are dropped on save. */
  protected lines(items: string[]): string {
    return items.join('\n');
  }

  protected toLines(event: Event): string[] {
    return this.value(event).split('\n');
  }

  // ── Inline formatting for text areas: **bold**, *italic*, [link](url) ──

  protected format(area: HTMLTextAreaElement, kind: 'bold' | 'italic' | 'link', field: string): void {
    const { selectionStart: start, selectionEnd: end, value } = area;
    const selected = value.slice(start, end) || (kind === 'link' ? 'link text' : 'text');
    let insert: string;
    if (kind === 'link') {
      const url = prompt('Link address (https://… or a site path like /posts/…)', 'https://');
      if (!url || url === 'https://') return;
      insert = `[${selected}](${url.trim()})`;
    } else {
      const mark = kind === 'bold' ? '**' : '*';
      insert = `${mark}${selected}${mark}`;
    }
    const next = value.slice(0, start) + insert + value.slice(end);
    this.patch({ [field]: next });
    afterNextRender(
      () => {
        area.focus();
        area.setSelectionRange(start, start + insert.length);
      },
      { injector: this.injector },
    );
  }

  // ── Repeating parts ──

  protected setGalleryImage(b: GalleryBlock, i: number, image: ImageRef | null | undefined): void {
    const images = [...b.images];
    if (image) images[i] = image;
    else images.splice(i, 1);
    this.patch({ images });
  }

  protected addGalleryImage(b: GalleryBlock, image: ImageRef | null | undefined): void {
    if (image) this.patch({ images: [...b.images, image] });
  }

  protected setStep(b: StepsBlock, i: number, change: Partial<StepsBlock['steps'][number]>): void {
    const steps = b.steps.map((s, j) => (j === i ? { ...s, ...change } : s));
    this.patch({ steps });
  }

  protected setStepImage(b: StepsBlock, i: number, image: ImageRef | null | undefined): void {
    const steps = b.steps.map((s, j) => {
      if (j !== i) return s;
      const { image: _old, ...rest } = s;
      return image ? { ...rest, image } : rest;
    });
    this.patch({ steps });
  }

  protected moveStep(b: StepsBlock, i: number, by: -1 | 1): void {
    const steps = [...b.steps];
    const [s] = steps.splice(i, 1);
    steps.splice(i + by, 0, s!);
    this.patch({ steps });
  }

  protected removeStep(b: StepsBlock, i: number): void {
    this.patch({ steps: b.steps.filter((_, j) => j !== i) });
  }

  protected addStep(b: StepsBlock): void {
    this.patch({ steps: [...b.steps, { title: '', text: '' }] });
    this.focusLater(`${this.uid()}-step-${b.steps.length}-title`);
  }

  protected setFaq(b: FaqBlock, i: number, change: Partial<FaqBlock['items'][number]>): void {
    this.patch({ items: b.items.map((q, j) => (j === i ? { ...q, ...change } : q)) });
  }

  protected removeFaq(b: FaqBlock, i: number): void {
    this.patch({ items: b.items.filter((_, j) => j !== i) });
  }

  protected addFaq(b: FaqBlock): void {
    this.patch({ items: [...b.items, { question: '', answer: '' }] });
    this.focusLater(`${this.uid()}-faq-${b.items.length}-q`);
  }

  protected setHeader(b: TableBlock, c: number, text: string): void {
    this.patch({ headers: b.headers.map((h, j) => (j === c ? text : h)) });
  }

  protected setCell(b: TableBlock, r: number, c: number, text: string): void {
    this.patch({ rows: b.rows.map((row, i) => (i === r ? row.map((cell, j) => (j === c ? text : cell)) : row)) });
  }

  protected addRow(b: TableBlock): void {
    this.patch({ rows: [...b.rows, b.headers.map(() => '')] });
    this.focusLater(`${this.uid()}-cell-${b.rows.length}-0`);
  }

  protected removeRow(b: TableBlock, r: number): void {
    this.patch({ rows: b.rows.filter((_, i) => i !== r) });
  }

  protected addColumn(b: TableBlock): void {
    if (b.headers.length >= 12) return;
    this.patch({ headers: [...b.headers, ''], rows: b.rows.map((r) => [...r, '']) });
    this.focusLater(`${this.uid()}-head-${b.headers.length}`);
  }

  protected removeColumn(b: TableBlock, c: number): void {
    if (b.headers.length <= 1) return;
    this.patch({ headers: b.headers.filter((_, j) => j !== c), rows: b.rows.map((r) => r.filter((_, j) => j !== c)) });
  }

  private focusLater(id: string): void {
    afterNextRender(() => this.document.getElementById(id)?.focus(), { injector: this.injector });
  }
}
