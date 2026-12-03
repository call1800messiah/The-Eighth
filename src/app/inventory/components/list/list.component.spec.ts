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

  it('filters by query across name and owner', () => {
    const sword = { id: 'a', name: 'Schwert', character: 'Alrik' };
    const rope = { id: 'b', name: 'Seil', character: 'Bosper' };
    const ids = (text: string) => (component as any).filterItems([[sword, rope], text]).map((i: any) => i.id);
    expect(ids('schwert alrik')).toEqual(['a']);
    expect(ids('alrik | seil')).toEqual(['a', 'b']);
  });
});
