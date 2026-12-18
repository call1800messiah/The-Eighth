import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';

export interface Toast {
  id: number;
  message: string;
  link?: { label: string; url: string };
}

const DEFAULT_DURATION_MS = 6000;

/**
 * Short messages at the bottom of the screen that go away on their own,
 * for things the user did not open a dialog for (a play link that could not
 * start playback). Shown by the one `<app-toast>` in the app layout.
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
  private toasts = new BehaviorSubject<Toast[]>([]);
  private nextId = 1;

  readonly toasts$: Observable<Toast[]> = this.toasts.asObservable();

  show(message: string, options: { link?: Toast['link']; durationMs?: number } = {}): void {
    const toast: Toast = { id: this.nextId++, message, ...(options.link ? { link: options.link } : {}) };
    this.toasts.next([...this.toasts.value, toast]);
    setTimeout(() => this.dismiss(toast.id), options.durationMs ?? DEFAULT_DURATION_MS);
  }

  dismiss(id: number): void {
    const remaining = this.toasts.value.filter(toast => toast.id !== id);
    if (remaining.length !== this.toasts.value.length) {
      this.toasts.next(remaining);
    }
  }
}
