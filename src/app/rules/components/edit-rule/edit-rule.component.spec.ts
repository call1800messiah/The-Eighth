import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { RulesService } from '../../services/rules.service';
import { EditRuleComponent } from './edit-rule.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('EditRuleComponent', () => {
  let component: EditRuleComponent;
  let fixture: ComponentFixture<EditRuleComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [EditRuleComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: RulesService, useValue: {
          getRulesConfig: async () => ({ addableRuleTypes: { advantage: { cost: 'string' } } }),
          store: async () => ({ success: false }),
        } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(EditRuleComponent);
    component = fixture.componentInstance;
    component.props = {} as any;
  });

  it('loads the configured fields before patching a rule and keeps edits on failure', async () => {
    spyOn(component.dismissPopover, 'emit');
    component.props = { id: 'a', type: 'advantage', name: 'Begabung', cost: '5 GP' };
    await component.ngOnInit();
    expect(component.ruleForm.value.cost).toBe('5 GP');
    await component.save();
    expect(component.dismissPopover.emit).not.toHaveBeenCalled();
    expect(component.error).toContain('nicht gespeichert');
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
