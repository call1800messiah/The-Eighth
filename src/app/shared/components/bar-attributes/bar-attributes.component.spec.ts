import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { BarAttributesComponent } from './bar-attributes.component';
import { RulesService } from '../../../rules/services/rules.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('BarAttributesComponent', () => {
  let component: BarAttributesComponent;
  let fixture: ComponentFixture<BarAttributesComponent>;
  let allowedAttributes: any[];

  beforeEach(async () => {
    allowedAttributes = [
      { shortCode: 'lep', displayStyle: 'bar', order: 2 },
      { shortCode: 'mu', displayStyle: 'value', order: 3 },
      { shortCode: 'asp', displayStyle: 'bar', order: 1 },
    ];
    await TestBed.configureTestingModule({
      declarations: [BarAttributesComponent],
      providers: [
        ...createComponentTestProviders(),
        {
          provide: RulesService,
          useValue: { getRulesConfig: () => Promise.resolve({ allowedAttributes }) },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(BarAttributesComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('attributeValues', [
      { type: 'lep', current: 30, max: 30 },
      { type: 'mu', current: 14, max: 14 },
      { type: 'asp', current: 20, max: 25 },
    ]);
    fixture.componentRef.setInput('canEdit', false);
    fixture.componentRef.setInput('personId', 'p1');
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show the bar attributes in rules order', () => {
    expect(component.bars.map((bar) => bar.type)).toEqual(['asp', 'lep']);
  });

  // The combat view keeps this component and hands it new values on every
  // realtime update; reading them only once left the bars at the old value.
  it('should follow new attribute values', () => {
    fixture.componentRef.setInput('attributeValues', [{ type: 'lep', current: 12, max: 30 }]);
    fixture.detectChanges();
    expect(component.bars).toEqual([{ type: 'lep', current: 12, max: 30 }]);
  });

  it('should leave the shared rules list as it is', () => {
    expect(allowedAttributes.map((att) => att.shortCode)).toEqual(['lep', 'mu', 'asp']);
  });
});
