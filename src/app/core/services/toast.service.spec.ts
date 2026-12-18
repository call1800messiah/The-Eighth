import { TestBed, fakeAsync, tick } from '@angular/core/testing';

import { Toast, ToastService } from './toast.service';

describe('ToastService', () => {
  let service: ToastService;
  let toasts: Toast[];

  beforeEach(() => {
    service = TestBed.inject(ToastService);
    service.toasts$.subscribe(list => toasts = list);
  });

  it('starts empty', () => {
    expect(toasts).toEqual([]);
  });

  it('shows a toast and hides it after six seconds', fakeAsync(() => {
    service.show('Öffne Spotify auf diesem Gerät');
    expect(toasts.map(t => t.message)).toEqual(['Öffne Spotify auf diesem Gerät']);
    tick(5999);
    expect(toasts.length).toBe(1);
    tick(1);
    expect(toasts).toEqual([]);
  }));

  it('honours a custom duration', fakeAsync(() => {
    service.show('kurz', { durationMs: 1000 });
    tick(1000);
    expect(toasts).toEqual([]);
  }));

  it('keeps the link', fakeAsync(() => {
    service.show('Spotify neu verbinden', { link: { label: 'Einstellungen', url: '/settings' } });
    expect(toasts[0].link).toEqual({ label: 'Einstellungen', url: '/settings' });
    tick(6000);
  }));

  it('stacks toasts in call order and dismisses one at once', fakeAsync(() => {
    service.show('eins');
    service.show('zwei');
    expect(toasts.map(t => t.message)).toEqual(['eins', 'zwei']);
    service.dismiss(toasts[0].id);
    expect(toasts.map(t => t.message)).toEqual(['zwei']);
    tick(6000);
    expect(toasts).toEqual([]);
  }));
});
