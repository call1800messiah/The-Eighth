import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { RulesListComponent } from './rules-list.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('RulesListComponent', () => {
  let component: RulesListComponent;
  let fixture: ComponentFixture<RulesListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [RulesListComponent],
      providers: createComponentTestProviders(),
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(RulesListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('opens a linked rule regardless of the stored filter', () => {
    Object.assign(TestBed.inject(ActivatedRoute), { queryParamMap: of(convertToParamMap({ rule: 's' })) });
    const linked = TestBed.createComponent(RulesListComponent);
    linked.detectChanges();
    expect(linked.nativeElement.querySelector('app-rule-card').ruleId).toBe('s');
    expect(linked.nativeElement.querySelector('app-top-bar-filter')).toBeNull();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('filters by query across name and type label', () => {
    const luck = { id: 'a', name: 'Glück', type: 'advantage' };
    const spark = { id: 'b', name: 'Funkenflug', type: 'cantrip' };
    const ids = (text: string) => (component as any).filterRulesByText([[luck, spark], text]).map((r: any) => r.id);
    expect(ids('vorteile glück')).toEqual(['a']);
    expect(ids('glück | funken')).toEqual(['a', 'b']);
  });
});
