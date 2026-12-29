import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { applyTextSize, cachedTextSize } from '../text-size';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { TextSizeService } from './text-size.service';

describe('TextSizeService', () => {
  let user$: BehaviorSubject<any>;
  let eq: jasmine.Spy;
  let update: jasmine.Spy;
  const root = () => document.documentElement.style.fontSize;

  function create(user: any = null): TextSizeService {
    user$ = new BehaviorSubject(user);
    eq = jasmine.createSpy('eq').and.resolveTo({ error: null });
    update = jasmine.createSpy('update').and.returnValue({ eq });
    TestBed.configureTestingModule({ providers: [
      { provide: ApiService, useValue: { from: () => ({ update }) } },
      { provide: AuthService, useValue: { user$, get user() { return user$.value; } } },
    ] });
    return TestBed.inject(TextSizeService);
  }

  beforeEach(() => localStorage.removeItem('text-size'));
  afterEach(() => {
    localStorage.removeItem('text-size');
    applyTextSize(undefined);
  });

  it('starts with the size cached on the device', () => {
    localStorage.setItem('text-size', '16');
    expect(create().size()).toBe(16);
    localStorage.setItem('text-size', '40');
    expect(cachedTextSize()).toBeUndefined();
  });

  it('takes the size of the user row once it has loaded, and caches it', () => {
    const service = create({ id: 'u' });
    expect(service.size()).toBe(18);
    user$.next({ id: 'u', textSize: 16 });
    expect(service.size()).toBe(16);
    expect(root()).toBe('16px');
    expect(cachedTextSize()).toBe(16);
    user$.next(null);
    expect(root()).toBe('16px');
  });

  it('saves a choice on the own row', async () => {
    const service = create({ id: 'u', textSize: 18 });
    expect(await service.set(16)).toBeTrue();
    expect(update).toHaveBeenCalledOnceWith({ text_size: 16 });
    expect(eq).toHaveBeenCalledOnceWith('id', 'u');
    expect(root()).toBe('16px');
  });

  it('goes back to the old size when saving fails', async () => {
    const service = create({ id: 'u', textSize: 18 });
    spyOn(console, 'error');
    eq.and.resolveTo({ error: { message: 'no' } });
    expect(await service.set(16)).toBeFalse();
    expect(service.size()).toBe(18);
    expect(root()).toBe('');
    expect(cachedTextSize()).toBe(18);
  });

  it('is not undone by an old row that arrives while saving', async () => {
    const service = create({ id: 'u', textSize: 18 });
    const saved = service.set(16);
    user$.next({ id: 'u', textSize: 18 });
    await saved;
    expect(service.size()).toBe(16);
  });
});
