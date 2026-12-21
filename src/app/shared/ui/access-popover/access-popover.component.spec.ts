import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { UiAccessPopoverComponent } from './access-popover.component';
import { AccessStateService, MemberAccess } from '../../services/access-state.service';

describe('UiAccessPopoverComponent', () => {
  let fixture: ComponentFixture<UiAccessPopoverComponent>;
  let access: { watchMany: jasmine.Spy; changeMany: jasmine.Spy };
  let closed: boolean[];
  const el = () => fixture.nativeElement as HTMLElement;

  const member = (id: string, name: string, seen: number): MemberAccess =>
    ({ user: { id, name, isGM: false } as any, seen, total: 3 });

  beforeEach(() => {
    access = {
      watchMany: jasmine.createSpy('watchMany').and.returnValue(of([
        member('ana', 'Ana', 3), member('ben', 'Ben', 1), member('cleo', 'Cleo', 0),
      ])),
      changeMany: jasmine.createSpy('changeMany').and.resolveTo(true),
    };
    TestBed.configureTestingModule({ providers: [{ provide: AccessStateService, useValue: access }] });
    fixture = TestBed.createComponent(UiAccessPopoverComponent);
    fixture.componentRef.setInput('entityType', 'image');
    fixture.componentRef.setInput('ids', ['i1', 'i2', 'i3']);
    fixture.componentRef.setInput('owners', { i1: 'gm', i2: 'gm', i3: 'gm' });
    closed = [];
    fixture.componentInstance.closed.subscribe(v => closed.push(v));
    fixture.detectChanges();
  });

  const box = (name: string) => Array.from(el().querySelectorAll<HTMLInputElement>('input[type="checkbox"]'))
    .find(input => input.closest('li')!.textContent!.includes(name))!;
  const button = (label: string) => Array.from(el().querySelectorAll<HTMLButtonElement>('button'))
    .find(b => b.textContent!.trim() === label)!;
  const click = (name: string) => { box(name).click(); fixture.detectChanges(); };

  it('watches the access of the selected items', () => {
    expect(access.watchMany).toHaveBeenCalledWith('image', ['i1', 'i2', 'i3'], { i1: 'gm', i2: 'gm', i3: 'gm' });
  });

  it('shows ticked, mixed and empty rows with their counts', () => {
    expect(box('Ana').checked).toBeTrue();
    expect(box('Ben').indeterminate).toBeTrue();
    expect(box('Ben').getAttribute('aria-checked')).toBe('mixed');
    expect(box('Cleo').checked).toBeFalse();
    expect(box('Cleo').indeterminate).toBeFalse();
    expect(box('Ben').closest('li')!.textContent).toContain('1 von 3');
  });

  it('lists the GM as seeing everything, ticked and fixed', () => {
    const gm = box('Spielleitung');
    expect(gm.checked).toBeTrue();
    expect(gm.disabled).toBeTrue();
  });

  it('turns a mixed row into all, then none, then all', () => {
    click('Ben');
    expect(box('Ben').checked).toBeTrue();
    expect(box('Ben').indeterminate).toBeFalse();
    click('Ben');
    expect(box('Ben').checked).toBeFalse();
    click('Ben');
    expect(box('Ben').checked).toBeTrue();
  });

  it('sends only the rows that were changed', async () => {
    click('Cleo');
    click('Ana');
    button('Übernehmen').click();
    await fixture.whenStable();
    expect(access.changeMany).toHaveBeenCalledWith('image', ['i1', 'i2', 'i3'], ['cleo'], ['ana']);
    expect(closed).toEqual([true]);
  });

  it('leaves an untouched mixed row out of both lists', async () => {
    click('Cleo');
    button('Übernehmen').click();
    await fixture.whenStable();
    const [, , grant, revoke] = access.changeMany.calls.mostRecent().args;
    expect(grant).not.toContain('ben');
    expect(revoke).not.toContain('ben');
  });

  it('gives everyone or no one access in one go', async () => {
    button('Allen geben').click();
    fixture.detectChanges();
    expect(box('Cleo').checked && box('Ben').checked).toBeTrue();
    button('Niemandem').click();
    fixture.detectChanges();
    expect(box('Ana').checked || box('Ben').checked).toBeFalse();
    button('Übernehmen').click();
    await fixture.whenStable();
    expect(access.changeMany).toHaveBeenCalledWith('image', ['i1', 'i2', 'i3'], [], ['ana', 'ben']);
  });

  it('closes without a change on Abbrechen and on Escape', () => {
    button('Abbrechen').click();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(closed).toEqual([false, false]);
    expect(access.changeMany).not.toHaveBeenCalled();
  });

  it('closes without a call when nothing was changed', async () => {
    button('Übernehmen').click();
    await fixture.whenStable();
    expect(access.changeMany).not.toHaveBeenCalled();
    expect(closed).toEqual([false]);
  });
});
