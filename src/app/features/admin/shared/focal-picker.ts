import { Component, computed, input, model } from '@angular/core';

/**
 * Click (or use the arrow keys) to mark the part of the image that must stay visible when it's
 * cropped, e.g. square cards or wide heroes. Stored in % and applied as object-position.
 */
@Component({
  selector: 'app-focal-picker',
  template: `
    <div class="flex flex-col gap-2">
      <div
        class="relative cursor-crosshair overflow-hidden rounded-md bg-surface-container-high"
        role="slider"
        tabindex="0"
        aria-label="Focal point"
        [attr.aria-valuetext]="valueText()"
        aria-valuemin="0"
        aria-valuemax="100"
        [attr.aria-valuenow]="focal().x"
        (click)="pick($event)"
        (keydown)="nudge($event)"
      >
        <img [src]="src()" alt="" class="block max-h-72 w-full object-contain select-none" draggable="false" />
        <span
          class="pointer-events-none absolute size-7 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_2px_rgba(0,0,0,0.5)]"
          [style.left.%]="focal().x"
          [style.top.%]="focal().y"
          aria-hidden="true"
        ></span>
      </div>
      <p class="text-body-sm text-on-surface-variant">Focal point {{ valueText() }}. Click the image, or focus it and use the arrow keys.</p>
      <div class="grid grid-cols-3 gap-2" aria-hidden="true">
        @for (shape of previews; track shape.label) {
          <div class="flex flex-col gap-1">
            <img [src]="src()" alt="" class="w-full rounded object-cover" [style.aspect-ratio]="shape.ratio" [style.object-position]="position()" />
            <span class="text-center text-body-sm text-on-surface-variant">{{ shape.label }}</span>
          </div>
        }
      </div>
    </div>
  `,
})
export class FocalPicker {
  readonly src = input.required<string>();
  readonly focal = model<{ x: number; y: number }>({ x: 50, y: 50 });

  protected readonly previews = [
    { label: 'Card', ratio: '4 / 3' },
    { label: 'Square', ratio: '1 / 1' },
    { label: 'Wide', ratio: '16 / 7' },
  ];

  protected readonly position = computed(() => `${this.focal().x}% ${this.focal().y}%`);
  protected readonly valueText = computed(() => `${this.focal().x}% across, ${this.focal().y}% down`);

  protected pick(event: MouseEvent): void {
    const img = (event.currentTarget as HTMLElement).querySelector('img');
    if (!img) return;
    const box = img.getBoundingClientRect();
    // object-contain may letterbox: measure against the drawn image, not the element.
    const ratio = img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : box.width / box.height;
    const drawnW = Math.min(box.width, box.height * ratio);
    const drawnH = drawnW / ratio;
    const left = box.left + (box.width - drawnW) / 2;
    const top = box.top + (box.height - drawnH) / 2;
    const clamp = (v: number) => Math.round(Math.min(100, Math.max(0, v)));
    this.focal.set({ x: clamp(((event.clientX - left) / drawnW) * 100), y: clamp(((event.clientY - top) / drawnH) * 100) });
  }

  protected nudge(event: KeyboardEvent): void {
    const step = event.shiftKey ? 10 : 5;
    const moves: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const move = moves[event.key];
    if (event.key === 'Home') {
      event.preventDefault();
      this.focal.set({ x: 50, y: 50 });
      return;
    }
    if (!move) return;
    event.preventDefault();
    const clamp = (v: number) => Math.min(100, Math.max(0, v));
    this.focal.update((f) => ({ x: clamp(f.x + move[0]), y: clamp(f.y + move[1]) }));
  }
}
