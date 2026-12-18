import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';

import { ListComponent } from './list.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('ListComponent', () => {
  let component: ListComponent;
  let fixture: ComponentFixture<ListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ListComponent],
      providers: createComponentTestProviders(),
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(ListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('filters by query across name and description', () => {
    const slayer = { id: 'a', name: 'Drachentöter', description: 'Einen Drachen besiegt' };
    const digger = { id: 'b', name: 'Goldgräber', description: 'Drachengold gefunden' };
    const ids = (text: string) => (component as any).filterAchievements([[slayer, digger], text]).map((a: any) => a.id);
    expect(ids('drachen besiegt')).toEqual(['a']);
    expect(ids('drachen -gold')).toEqual(['a']);
  });
});


describe('ListComponent opened from a person page', () => {
  it('highlights the achievement and clears the stored filter', async () => {
    localStorage.setItem('achievements-filter', 'etwas');
    const providers = createComponentTestProviders().map((provider: any) =>
      provider?.provide === ActivatedRoute
        ? { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap({ achievement: 'a1' })) } }
        : provider
    );
    await TestBed.configureTestingModule({
      declarations: [ListComponent],
      providers,
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    const fixture = TestBed.createComponent(ListComponent);
    fixture.detectChanges();
    expect(fixture.componentInstance.highlightedAchievementId).toBe('a1');
    expect(fixture.componentInstance.initialFilterText).toBe('');

    // The filter's first emission is the cleared text: shown, not stored
    fixture.componentInstance.onFilterChanged('');
    expect(localStorage.getItem('achievements-filter')).toBe('etwas');
    // Typing stores again
    fixture.componentInstance.onFilterChanged('Drache');
    expect(localStorage.getItem('achievements-filter')).toBe('Drache');
    localStorage.removeItem('achievements-filter');
  });
});
