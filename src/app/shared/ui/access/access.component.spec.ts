import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, Subject } from 'rxjs';

import { UiAccessComponent } from './access.component';
import { AccessState, AccessStateService } from '../../services/access-state.service';
import { AuthService } from '../../../core/services/auth.service';
import type { AccessControlledItem } from '../../../core/models/access-controlled-item';

describe('UiAccessComponent', () => {
  const item: AccessControlledItem = { id: 'doc-1', collection: 'people', owner: 'owner-1', access: [] };
  let fixture: ComponentFixture<UiAccessComponent>;
  let state$: Subject<AccessState>;
  let access: { watch: jasmine.Spy; edit: jasmine.Spy };
  let user$: BehaviorSubject<any>;

  beforeEach(() => {
    state$ = new Subject();
    access = { watch: jasmine.createSpy('watch').and.returnValue(state$), edit: jasmine.createSpy('edit') };
    user$ = new BehaviorSubject<any>({ id: 'gm-1', isGM: true });
    TestBed.configureTestingModule({
      imports: [UiAccessComponent],
      providers: [
        { provide: AccessStateService, useValue: access },
        { provide: AuthService, useValue: { user$ } },
      ],
    });
    fixture = TestBed.createComponent(UiAccessComponent);
    fixture.componentRef.setInput('item', item);
    fixture.detectChanges();
  });

  const button = () => fixture.nativeElement.querySelector('button') as HTMLButtonElement | null;
  const show = (state: Omit<AccessState, 'ownerName'> & { ownerName?: string }) => {
    state$.next({ ownerName: '', ...state });
    fixture.detectChanges();
  };

  it('shows a lock for an item only its creator and the GM see', () => {
    user$.next({ id: 'owner-1', isGM: false });
    show({ state: 'none', names: ['GM', 'Owner'], sharedWith: [], ownerName: 'Owner' });
    expect(button()!.classList).toContain('ui-access--none');
    expect(button()!.getAttribute('aria-label')).toBe('Nur du und die Spielleitung');
    expect(button()!.dataset['icon']).toBe('lock');
  });

  it('names the creator when the GM looks at someone else\'s item', () => {
    show({ state: 'none', names: ['Ana', 'GM'], sharedWith: [], ownerName: 'Ana' });
    expect(button()!.getAttribute('aria-label')).toBe('Nur Ana und die Spielleitung');
  });

  it('does not query anything for a viewer who cannot change the access', () => {
    access.watch.calls.reset();
    user$.next({ id: 'player-a', isGM: false });
    fixture.componentRef.setInput('item', { ...item, id: 'doc-3' });
    fixture.detectChanges();
    expect(access.watch).not.toHaveBeenCalled();
  });

  it('names everyone it is shared with', () => {
    show({ state: 'some', names: ['Ana', 'Ben', 'GM'], sharedWith: ['Ana', 'Ben'] });
    expect(button()!.classList).toContain('ui-access--some');
    expect(button()!.getAttribute('aria-label')).toBe('Sichtbar für: Ana, Ben');
    expect(button()!.title).toBe('Sichtbar für: Ana, Ben');
    expect(button()!.dataset['icon']).toBe('users');
  });

  it('shows an eye for an item everyone sees', () => {
    show({ state: 'all', names: [], sharedWith: ['Ana', 'Ben'] });
    expect(button()!.classList).toContain('ui-access--all');
    expect(button()!.getAttribute('aria-label')).toBe('Für alle sichtbar');
    expect(button()!.dataset['icon']).toBe('eye');
  });

  it('opens the access form without triggering the row behind it', () => {
    show({ state: 'none', names: [], sharedWith: [] });
    const row = jasmine.createSpy('row');
    fixture.nativeElement.addEventListener('click', row);
    button()!.click();
    expect(access.edit).toHaveBeenCalledWith(item);
    expect(row).not.toHaveBeenCalled();
  });

  it('shows nothing to someone who may not change the access', () => {
    user$.next({ id: 'player-a', isGM: false });
    show({ state: 'some', names: [], sharedWith: [] });
    expect(button()).toBeNull();
  });

  it('does not watch again for a new object of the same item', () => {
    fixture.componentRef.setInput('item', { ...item });
    fixture.detectChanges();
    expect(access.watch).toHaveBeenCalledTimes(1);
  });

  it('watches again when the item or its owner changes', () => {
    fixture.componentRef.setInput('item', { ...item, owner: 'owner-2' });
    fixture.detectChanges();
    fixture.componentRef.setInput('item', { ...item, id: 'doc-2', owner: 'owner-2' });
    fixture.detectChanges();
    expect(access.watch).toHaveBeenCalledTimes(3);
  });

  it('shows the owner their indicator', () => {
    user$.next({ id: 'owner-1', isGM: false });
    show({ state: 'none', names: [], sharedWith: [] });
    expect(button()).not.toBeNull();
  });
});
