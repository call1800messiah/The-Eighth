import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { AchievementService } from '../../services/achievement.service';
import { ListComponent } from './list.component';

describe('Achievements ListComponent', () => {
  const alrik = { id: 'p1', name: 'Alrik', owner: 'user-1' };
  const berta = { id: 'p2', name: 'Berta', owner: 'other' };
  const slayer = { id: 'a', name: 'Drachentöter', description: 'Einen Drachen besiegt', people: [berta, alrik], unlocked: new Date() };
  const digger = { id: 'b', name: 'Goldgräber', description: 'Drachengold gefunden', people: [alrik], unlocked: new Date() };

  function create(params: Record<string, string> = {}): any {
    TestBed.configureTestingModule({
      declarations: [ListComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: AchievementService, useValue: { getAchievements: () => new BehaviorSubject([slayer, digger]) } },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap(params)) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const fixture = TestBed.createComponent(ListComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }
  const ids = (list: any) => list.shown().map((achievement: any) => achievement.id);

  beforeEach(() => localStorage.removeItem('achievements-filter'));
  afterEach(() => localStorage.removeItem('achievements-filter'));

  it('filters by name and description', () => {
    const list = create();
    list.setFilter('drachen besiegt');
    expect(ids(list)).toEqual(['a']);
    list.setFilter('drachen -gold');
    expect(ids(list)).toEqual(['a']);
  });

  it('offers everyone who earned something, with counts, and filters by them', () => {
    const list = create();
    expect(list.chips().map((chip: any) => [chip.label, chip.count])).toEqual([['Alrik', 2], ['Berta', 1]]);
    list.person.set('p2');
    expect(ids(list)).toEqual(['a']);
  });

  it('marks a linked achievement and clears the filter for this visit only', () => {
    localStorage.setItem('achievements-filter', 'etwas');
    const list = create({ achievement: 'a' });
    expect(list.linked()).toBe('a');
    expect(ids(list)).toEqual(['a', 'b']);
    expect(localStorage.getItem('achievements-filter')).toBe('etwas');
    list.setFilter('Drache');
    expect(localStorage.getItem('achievements-filter')).toBe('Drache');
  });
});
