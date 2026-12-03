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

  it('filters by query across name, interval, benefit, skills and milestones', () => {
    const forge = {
      id: 'a', name: 'Schmiede', interval: 'Woche', benefit: 'Waffen',
      requirements: [{ skill: 'Metallbearbeitung' }], milestones: [{ description: 'Esse gebaut' }],
    };
    const library = {
      id: 'b', name: 'Bibliothek', interval: 'Monat', benefit: 'Wissen',
      requirements: [{ skill: 'Rechnen' }], milestones: [{ description: 'Regale gebaut' }],
    };
    const ids = (text: string) => (component as any).filterProjectsByText([[forge, library], text, false])[0].map((p: any) => p.id);
    expect(ids('metall esse')).toEqual(['a']);
    expect(ids('gebaut -woche')).toEqual(['b']);
  });
});
