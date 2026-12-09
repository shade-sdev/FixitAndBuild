import { Service, signal } from '@angular/core';

export type ToastType = 'success' | 'error' | 'info';

export interface Toast {
  id: number;
  message: string;
  type: ToastType;
}

/** Short status messages in the backoffice, announced to screen readers by the toast region. */
@Service()
export class ToastService {
  private readonly _toasts = signal<Toast[]>([]);
  readonly toasts = this._toasts.asReadonly();
  private nextId = 0;

  show(message: string, type: ToastType = 'info', duration = 5000): void {
    const toast: Toast = { id: this.nextId++, message, type };
    this._toasts.update((ts) => [...ts.slice(-3), toast]);
    // Errors stay until dismissed: they may need reading twice.
    if (type !== 'error') setTimeout(() => this.dismiss(toast.id), duration);
  }

  dismiss(id: number): void {
    this._toasts.update((ts) => ts.filter((t) => t.id !== id));
  }
}
