import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { firstValueFrom, of } from 'rxjs';

import { BarAttributesComponent } from './bar-attributes.component';
import { RulesService } from '../../../rules/services/rules.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('BarAttributesComponent', () => {
  let component: BarAttributesComponent;
  let fixture: ComponentFixture<BarAttributesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [BarAttributesComponent],
      providers: [
        ...createComponentTestProviders(),
        {
          provide: RulesService,
          useValue: {
            getRulesConfig: () => Promise.resolve({
              allowedAttributes: [{ shortCode: 'lep', displayStyle: 'bar', order: 1 }],
            }),
          },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(BarAttributesComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('attributeValues$', of([{ type: 'lep', current: 30, max: 30 }]));
    fixture.componentRef.setInput('canEdit', false);
    fixture.componentRef.setInput('personId', 'p1');
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // The combat view hands a reused component a new stream on every realtime
  // update; reading only the first one left the bars at the old value.
  it('should switch to a new attribute stream', async () => {
    fixture.componentRef.setInput('attributeValues$', of([{ type: 'lep', current: 12, max: 30 }]));
    fixture.detectChanges();
    const attributes = await firstValueFrom(component.attributes$);
    expect(attributes).toEqual([{ type: 'lep', current: 12, max: 30 }]);
  });
});
