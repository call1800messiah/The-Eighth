import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { LookupService } from '../../../core/services/lookup.service';
import { PanelService } from '../../../core/services/panel.service';
import { PeopleService } from '../../../people/services/people.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { RulesService } from '../../services/rules.service';
import { RulesListComponent } from './rules-list.component';

describe('RulesListComponent', () => {
  const luck = { id: 'a', name: 'Glück', type: 'advantage', hasLevels: true };
  const spark = { id: 'b', name: 'Funkenflug', type: 'cantrip' };
  const heal = { id: 'c', name: 'Balsam', type: 'spell', category: 'Heilung', attributeOne: 'kl', attributeTwo: 'in', attributeThree: 'ch' };
  let rules$: BehaviorSubject<any[]>;
  let lookup: any;

  function create(params: Record<string, string> = {}): any {
    rules$ = new BehaviorSubject<any[]>([]);
    lookup = { open: jasmine.createSpy('open').and.returnValue(true), current: signal<any>(null) };
    TestBed.configureTestingModule({
      declarations: [RulesListComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: RulesService, useValue: { getDynamicRules: () => rules$, loaded: () => true } },
        { provide: LookupService, useValue: lookup },
        { provide: PanelService, useValue: { activeTool: signal('search'), openForm: jasmine.createSpy('openForm') } },
        { provide: PeopleService, useValue: { getPeople: () => of([
          { id: 'p', owner: 'user-1', spells: [{ id: 'c' }] }, { id: 'q', owner: 'other', advantages: [{ id: 'a' }] },
        ]) } },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap(params)) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const fixture = TestBed.createComponent(RulesListComponent);
    fixture.detectChanges();
    rules$.next([luck, spark, heal]);
    fixture.detectChanges();
    return fixture.componentInstance;
  }
  const ids = (list: any) => list.sections().flatMap((section: any) => section.rules.map((rule: any) => rule.id));

  beforeEach(() => localStorage.removeItem('rules-filter'));
  afterEach(() => localStorage.removeItem('rules-filter'));

  it('filters by name, type and category', () => {
    const list = create();
    list.setFilter('vorteile glück');
    expect(ids(list)).toEqual(['a']);
    list.setFilter('zauber heilung');
    expect(ids(list)).toEqual(['c']);
    list.setFilter('glück | funken');
    expect(ids(list)).toEqual(['a', 'b']);
  });

  it('shows one type, with counts on the chips', () => {
    const list = create();
    expect(list.chips().map((chip: any) => [chip.label, chip.count])).toEqual([['Vorteile', 1], ['Zauber', 1], ['Zaubertricks', 1]]);
    list.type.set('spell');
    expect(ids(list)).toEqual(['c']);
    expect(list.sections()[0].rules[0].check).toBe('KL|IN|CH');
  });

  it('marks rules that need a level or a choice', () => {
    const list = create();
    rules$.next([luck, { ...luck, id: 'd', requiresDetails: true }, { ...spark, requiresDetails: true }, heal]);
    const pills = list.sections().flatMap((section: any) => section.rules.map((rule: any) => [rule.id, rule.pills]));
    expect(pills).toEqual([['a', ['Stufen']], ['d', ['Stufen', 'Auswahl']], ['c', []], ['b', ['Auswahl']]]);
  });

  it('narrows to what the viewer\'s own characters have', () => {
    const list = create();
    list.onlyMine.set(true);
    expect(ids(list)).toEqual(['c']);
  });

  it('opens a linked rule in the panel once the rules are there, and only once', () => {
    create({ rule: 'a' });
    expect(lookup.open).toHaveBeenCalledOnceWith({ type: 'rule', id: 'a', name: 'Glück' });
    rules$.next([luck, spark]);
    TestBed.tick();
    expect(lookup.open).toHaveBeenCalledTimes(1);
  });

  it('marks the rule the panel shows', () => {
    const list = create();
    lookup.current.set({ type: 'rule', id: 'b', name: 'Funkenflug' });
    expect(list.openId()).toBe('b');
    lookup.current.set({ type: 'person', id: 'b', name: 'x' });
    expect(list.openId()).toBeNull();
  });
});
