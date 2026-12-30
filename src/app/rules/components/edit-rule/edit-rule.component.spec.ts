import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';

import { RulesService } from '../../services/rules.service';
import { EditRuleComponent } from './edit-rule.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

@Directive({
  selector: 'app-rich-text-editor',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: EditorStubDirective, multi: true }],
})
class EditorStubDirective implements ControlValueAccessor {
  writeValue(): void {}
  registerOnChange(): void {}
  registerOnTouched(): void {}
}

describe('EditRuleComponent', () => {
  let component: EditRuleComponent;
  let fixture: ComponentFixture<EditRuleComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [EditRuleComponent],
      imports: [ReactiveFormsModule, EditorStubDirective],
      providers: [
        ...createComponentTestProviders(),
        { provide: RulesService, useValue: {
          getRulesConfig: async () => ({ addableRuleTypes: {
            advantage: { cost: 'string', hasLevels: 'boolean' },
            spell: { attributeOne: 'string', attributeTwo: 'string', attributeThree: 'string', cost: 'string', variants: 'string' },
          } }),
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
    expect(component.error()).toContain('nicht gespeichert');
  });

  it('follows the type and keeps what both types have', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const root = fixture.nativeElement as HTMLElement;
    const type = root.querySelector('select') as HTMLSelectElement;
    const choose = (value: string) => {
      type.value = value;
      type.dispatchEvent(new Event('change'));
      fixture.detectChanges();
    };
    choose('advantage');
    expect(root.querySelector('[type="checkbox"]')).not.toBeNull();
    component.ruleForm.patchValue({ name: 'Neu', cost: '5' });

    choose('spell');
    expect(root.querySelectorAll('.check input').length).toBe(3);
    expect(root.querySelector('[type="checkbox"]')).toBeNull();
    expect(component.ruleForm.value).toEqual({
      type: 'spell', name: 'Neu', rules: '', cost: '5', attributeOne: '', attributeTwo: '', attributeThree: '', variants: '',
    });
  });

  it('needs a type and a name that is not only spaces', async () => {
    await component.ngOnInit();
    component.ruleForm.patchValue({ name: 'Neu' });
    expect(component.ruleForm.valid).toBeFalse();
    component.ruleForm.patchValue({ type: 'advantage' });
    expect(component.ruleForm.valid).toBeTrue();
    component.ruleForm.patchValue({ name: '  ' });
    expect(component.ruleForm.valid).toBeFalse();
  });

  it('closes without saving on Abbrechen', async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const closed = spyOn(component.dismissPopover, 'emit');
    [...fixture.nativeElement.querySelectorAll('button')].find((button: any) => button.textContent.trim() === 'Abbrechen').click();
    expect(closed).toHaveBeenCalledOnceWith(false);
  });
});
