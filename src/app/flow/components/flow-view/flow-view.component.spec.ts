import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import { BehaviorSubject, of } from 'rxjs';

import { FlowViewComponent, filterItems, keepEdited } from './flow-view.component';
import { FlowService } from '../../services/flow.service';
import { AuthService } from '../../../core/services/auth.service';
import { DataService } from '../../../core/services/data.service';
import { LookupService } from '../../../core/services/lookup.service';
import { PopoverService } from '../../../core/services/popover.service';
import { ToastService } from '../../../core/services/toast.service';

registerLocaleData(localeDe, 'de');

describe('FlowViewComponent', () => {
  let fixture: ComponentFixture<FlowViewComponent>;
  let component: FlowViewComponent;
  let element: HTMLElement;
  let user$: BehaviorSubject<any>;
  let items$: BehaviorSubject<any[]>;
  let params$: BehaviorSubject<any>;
  let flows: any;
  let data: { getInfosOf: jasmine.Spy };
  let popover: { showPopover: jasmine.Spy };
  let toast: { show: jasmine.Spy };
  const alrik = { id: 'i1', type: 'person', personId: 'p1', order: 0, entity: { id: 'p1', name: 'Alrik', description: 'Ritter aus Gareth' } };
  const note = { id: 'i2', type: 'note', noteId: 'n1', order: 1, entity: { id: 'n1', title: 'Gerücht', content: 'Gareth brennt' } };
  const missing = { id: 'i3', type: 'quest', questId: 'q1', order: 2, entity: null };
  const count = () => element.querySelectorAll('app-flow-item').length;
  const clear = () => ['flow-view-filter', 'flow-open:f1', 'flow-open:f2'].forEach(key => localStorage.removeItem(key));

  async function settle() {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function render() {
    fixture = TestBed.createComponent(FlowViewComponent);
    component = fixture.componentInstance;
    element = fixture.nativeElement;
    await settle();
  }

  beforeEach(async () => {
    clear();
    user$ = new BehaviorSubject<any>({ id: 'gm', isGM: true });
    items$ = new BehaviorSubject<any[]>([alrik, note, missing]);
    params$ = new BehaviorSubject(convertToParamMap({ id: 'f1' }));
    flows = {
      loaded: signal(true),
      getFlowById: (id: string) => of(id === 'gone' ? null : { id, title: 'Konvoi', date: new Date(2026, 11, 4), items: [] }),
      getEnrichedFlowItems: () => items$,
      addItem: jasmine.createSpy('addItem').and.resolveTo(true),
      removeItem: jasmine.createSpy('removeItem').and.resolveTo(true),
      reorderItems: jasmine.createSpy('reorderItems').and.resolveTo(true),
    };
    data = { getInfosOf: jasmine.createSpy('getInfosOf').and.returnValue(of(new Map())) };
    popover = { showPopover: jasmine.createSpy('showPopover') };
    toast = { show: jasmine.createSpy('show') };
    TestBed.configureTestingModule({
      declarations: [FlowViewComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: FlowService, useValue: flows },
        { provide: AuthService, useValue: { user$ } },
        { provide: DataService, useValue: data },
        { provide: PopoverService, useValue: popover },
        { provide: ToastService, useValue: toast },
        { provide: LookupService, useValue: { openSearch: jasmine.createSpy('openSearch') } },
        { provide: ActivatedRoute, useValue: { paramMap: params$ } },
      ],
    });
    await render();
  });

  afterEach(clear);

  it('loads the info entries of all items through one watch, again only when the entries change', async () => {
    expect(data.getInfosOf).toHaveBeenCalledOnceWith(['p1', 'q1']);
    items$.next([{ ...note }, { ...alrik }, { ...missing }]);
    await settle();
    expect(data.getInfosOf).toHaveBeenCalledTimes(1);
    items$.next([alrik, { id: 'i4', type: 'place', placeId: 'l1', order: 3, entity: { id: 'l1', name: 'X' } }]);
    await settle();
    expect(data.getInfosOf.calls.mostRecent().args[0]).toEqual(['l1', 'p1']);
  });

  it('shows a missing entry to the GM, not to players', async () => {
    expect(count()).toBe(3);
    user$.next({ id: 'player', isGM: false });
    await settle();
    expect(count()).toBe(2);
    expect(element.querySelector('.actions')).toBeNull();
  });

  it('opens several items at once and remembers them per flow', async () => {
    component.toggle(alrik as any);
    component.toggle(note as any);
    expect(component.isOpen(alrik as any) && component.isOpen(note as any)).toBeTrue();
    component.toggle(note as any);
    fixture.destroy();
    await render();
    expect(component.isOpen(alrik as any)).toBeTrue();
    expect(component.isOpen(note as any)).toBeFalse();
    params$.next(convertToParamMap({ id: 'f2' }));
    await settle();
    expect(component.isOpen(alrik as any)).toBeFalse();
  });

  it('keeps an item with an open editor open and visible', async () => {
    component.openAll();
    component.setEditing(alrik as any, true);
    component.toggle(alrik as any);
    component.closeAll();
    expect(component.isOpen(alrik as any)).toBeTrue();
    expect(component.isOpen(note as any)).toBeFalse();
    component.setFilter('gerücht');
    await settle();
    expect(count()).toBe(2);
    component.setEditing(alrik as any, false);
    await settle();
    expect(count()).toBe(1);
  });

  it('reorders for a GM without a filter only', async () => {
    const drop = { previousIndex: 0, currentIndex: 1 };
    component.setFilter('Alrik');
    await component.onDrop(drop);
    component.setFilter('');
    user$.next({ id: 'player', isGM: false });
    await component.onDrop(drop);
    expect(flows.reorderItems).not.toHaveBeenCalled();
    user$.next({ id: 'gm', isGM: true });
    await component.onDrop(drop);
    expect(flows.reorderItems.calls.mostRecent().args[1].map((item: any) => item.id)).toEqual(['i2', 'i1', 'i3']);
  });

  it('adds a new note to the flow it was written in', async () => {
    component.addNote();
    params$.next(convertToParamMap({ id: 'f2' }));
    await popover.showPopover.calls.mostRecent().args[2].onSave({ id: 'n9' });
    expect(flows.addItem).toHaveBeenCalledOnceWith('f1', { type: 'note', noteId: 'n9' });
  });

  it('says when removing failed', async () => {
    flows.removeItem.and.resolveTo(false);
    await component.removeItem(alrik as any);
    expect(flows.removeItem).toHaveBeenCalledOnceWith('f1', 'i1');
    expect(toast.show).toHaveBeenCalled();
  });

  it('says that a session is missing once the sessions have loaded', async () => {
    params$.next(convertToParamMap({ id: 'gone' }));
    await settle();
    expect(element.textContent).toContain('Session nicht gefunden');
    flows.loaded.set(false);
    await settle();
    expect(element.textContent).not.toContain('nicht gefunden');
  });

  it('keeps an item being edited in place when it leaves the flow, until the edit ends', async () => {
    component.setEditing(alrik as any, true);
    await settle();
    const edited = element.querySelector('app-flow-item');
    items$.next([note, missing]);
    await settle();
    expect(count()).toBe(3);
    expect(element.querySelector('app-flow-item')).toBe(edited);
    expect(data.getInfosOf).toHaveBeenCalledTimes(1);
    component.setEditing(alrik as any, false);
    await settle();
    expect(count()).toBe(2);
  });

  it('keeps the last state of an item being edited when its entity goes', () => {
    const gone = { ...note, entity: null };
    expect(keepEdited([alrik, gone] as any, [alrik, note] as any, new Set(['i2']))).toEqual([alrik, note] as any);
    expect(keepEdited([alrik, gone] as any, [alrik, note] as any, new Set())).toEqual([alrik, gone] as any);
  });

  it('does not find a person by what is hidden from the viewer', () => {
    const person = { ...alrik, entity: { id: 'p1', name: 'Alrik von Gareth', title: 'Baron', owner: 'gm' } };
    const found = (text: string, user: any) => filterItems([person] as any, text, user).length;
    expect(found('alrik', { id: 'player' })).toBe(1);
    expect(found('gareth', { id: 'player' })).toBe(0);
    expect(found('baron', { id: 'player' })).toBe(0);
    expect(found('gareth baron', { id: 'player', viewName: true, viewTitle: true })).toBe(1);
  });

  it('filters across the fields, and leaves out missing entries whenever a filter is set', () => {
    const ids = (text: string) => filterItems([alrik, note, missing] as any, text, { id: 'gm', isGM: true } as any).map(item => item.id);
    expect(ids('  ')).toEqual(['i1', 'i2', 'i3']);
    expect(ids('gareth ritter')).toEqual(['i1']);
    expect(ids('alrik | gerücht')).toEqual(['i1', 'i2']);
    expect(ids('-alrik')).toEqual(['i2']);
  });
});
