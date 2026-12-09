import { Component, ElementRef, Injector, afterNextRender, inject, input, model } from '@angular/core';

import { ImageRef } from '../../../core/models/content';
import { Icon } from '../../../shared/components/icon/icon';
import { MediaPicker } from '../shared/media-picker';

/**
 * An image slot in the editor: choose from the library, then edit the alt text and caption that
 * belong to this use of the image (the library keeps its own defaults).
 */
@Component({
  selector: 'app-image-field',
  imports: [Icon],
  template: `
    @if (image()?.src; as src) {
      <div class="flex flex-col gap-gutter-sm sm:flex-row">
        <img
          [src]="src"
          alt=""
          class="aspect-[4/3] w-full shrink-0 rounded-md object-cover sm:w-40"
          [style.object-position]="image()!.focal ? image()!.focal!.x + '% ' + image()!.focal!.y + '%' : null"
        />
        <div class="flex min-w-0 flex-1 flex-col gap-gutter-sm">
          <div>
            <label [for]="id() + '-alt'" class="field-label">Alt text</label>
            <input
              [id]="id() + '-alt'"
              class="input"
              maxlength="300"
              [value]="image()!.alt"
              [attr.aria-invalid]="!image()!.alt.trim()"
              [attr.aria-describedby]="!image()!.alt.trim() ? id() + '-alt-error' : null"
              (input)="patch({ alt: value($event) })"
            />
            @if (!image()!.alt.trim()) {
              <p [id]="id() + '-alt-error'" class="field-error">Describe this image: it’s needed to publish.</p>
            }
          </div>
          @if (withCaption()) {
            <div>
              <label [for]="id() + '-caption'" class="field-label">Caption <span class="font-normal text-on-surface-variant">(optional)</span></label>
              <input [id]="id() + '-caption'" class="input" maxlength="500" [value]="image()!.caption ?? ''" (input)="patch({ caption: value($event) || undefined })" />
            </div>
          }
          <div class="flex flex-wrap gap-2">
            <button type="button" class="btn-outline btn-sm" (click)="choose()"><app-icon name="image" class="size-4" />Replace</button>
            @if (removable()) {
              <button type="button" class="btn-outline btn-sm" (click)="image.set(null)"><app-icon name="x" class="size-4" />Remove</button>
            }
          </div>
        </div>
      </div>
    } @else {
      <button
        type="button"
        class="flex w-full flex-col items-center justify-center gap-2 rounded-md border-2 border-dashed border-outline-variant bg-surface-container-low p-gutter-lg text-body-md text-on-surface-variant hover:border-primary hover:text-on-surface"
        (click)="choose()"
      >
        <app-icon name="image" class="size-6" />
        {{ emptyLabel() }}
      </button>
    }
  `,
})
export class ImageField {
  private readonly picker = inject(MediaPicker);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  readonly image = model<ImageRef | null | undefined>(null);
  /** Prefix for the inputs' ids. */
  readonly id = input.required<string>();
  readonly emptyLabel = input('Choose an image');
  readonly withCaption = input(true);
  readonly removable = input(true);

  protected async choose(): Promise<void> {
    const picked = await this.picker.open(this.emptyLabel());
    if (picked) this.image.set(picked);
    // The button that opened the dialog may be gone (empty slot → image): keep focus in this field.
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(picked ? 'input' : 'button')?.focus(), {
      injector: this.injector,
    });
  }

  protected patch(change: Partial<ImageRef>): void {
    const current = this.image();
    if (current) this.image.set({ ...current, ...change });
  }

  protected value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }
}
