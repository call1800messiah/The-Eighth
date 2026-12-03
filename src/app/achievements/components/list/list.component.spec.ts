import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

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
