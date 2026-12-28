import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { AuthService } from './auth.service';
import { LookupService } from './lookup.service';
import { PanelService } from './panel.service';
import { ToastService } from './toast.service';
import type { LookupRef } from '../models/lookup';

@Component({ selector: 'app-dummy', template: '' })
class DummyComponent {}

describe('LookupService', () => {
  const ref = (id: string): LookupRef => ({ type: 'person', id, name: id });
  let lookup: LookupService;
  let panel: PanelService;
  let user$: BehaviorSubject<any>;
  let toast: { show: jasmine.Spy };
  const trail = () => lookup.trail().map(step => step.id);

  beforeEach(() => {
    user$ = new BehaviorSubject<any>({ id: 'u1', isGM: true });
    toast = { show: jasmine.createSpy('show') };
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: { user$ } }, { provide: ToastService, useValue: toast }],
    });
    lookup = TestBed.inject(LookupService);
    panel = TestBed.inject(PanelService);
  });

  it('starts a new trail from the page and extends it from inside the panel', () => {
    lookup.open(ref('a'));
    lookup.open(ref('b'), { extend: true });
    expect(trail()).toEqual(['a', 'b']);
    expect(panel.activeTool()).toBe('search');
    lookup.open(ref('c'));
    expect(trail()).toEqual(['c']);
  });

  it('goes back to an entry that is already on the trail', () => {
    ['a', 'b', 'c'].forEach(id => lookup.open(ref(id), { extend: true }));
    lookup.open(ref('a'), { extend: true });
    expect(trail()).toEqual(['a']);
  });

  it('walks back step by step, or straight to a step or the results', () => {
    ['a', 'b', 'c'].forEach(id => lookup.open(ref(id), { extend: true }));
    lookup.back();
    expect(trail()).toEqual(['a', 'b']);
    lookup.goTo(0);
    expect(trail()).toEqual(['a']);
    lookup.goTo(-1);
    expect(lookup.current()).toBeNull();
  });

  it('opens the search field without ever closing the panel, and keeps the query', () => {
    lookup.query.set('nequ');
    lookup.open(ref('a'));
    lookup.openSearch();
    lookup.openSearch();
    expect(panel.activeTool()).toBe('search');
    expect(lookup.current()).toBeNull();
    expect(lookup.query()).toBe('nequ');
  });

  it('keeps query and trail while another tool is shown', () => {
    lookup.query.set('nequ');
    lookup.open(ref('a'));
    panel.openTool('dice');
    panel.openTool('search');
    expect(trail()).toEqual(['a']);
    expect(lookup.query()).toBe('nequ');
  });

  it('is refused with a toast while a form is open', () => {
    panel.openPopover('X', DummyComponent);
    expect(lookup.open(ref('a'))).toBeFalse();
    expect(lookup.openSearch()).toBeFalse();
    expect(trail()).toEqual([]);
    expect(panel.content()?.title).toBe('X');
    expect(toast.show).toHaveBeenCalledTimes(2);
  });

  it('returns to the entry when a form opened from the panel closes', () => {
    lookup.open(ref('a'));
    panel.openPopover('Zugriff regeln', DummyComponent);
    panel.close();
    expect(panel.activeTool()).toBe('search');
    expect(trail()).toEqual(['a']);
  });

  it('forgets everything for another user, and when the GM role changes', () => {
    for (const next of [{ id: 'u1', isGM: false }, { id: 'u2', isGM: false }]) {
      lookup.query.set('nequ');
      lookup.chip.set('note');
      lookup.open(ref('a'));
      user$.next(next);
      expect(lookup.query()).toBe('');
      expect(lookup.chip()).toBeNull();
      expect(trail()).toEqual([]);
    }
  });
});
