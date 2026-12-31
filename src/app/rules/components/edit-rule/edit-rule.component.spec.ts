import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Directive, NO_ERRORS_SCHEMA } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR, ReactiveFormsModule } from '@angular/forms';

import { of } from 'rxjs';

import { LookupService } from '../../../core/services/lookup.service';
import { PanelService } from '../../../core/services/panel.service';
import { UiTokenFieldComponent } from '../../../shared/ui/token-field/token-field.component';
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
  let service: { [key: string]: jasmine.Spy };
  let lookup: { current: jasmine.Spy; back: jasmine.Spy };
  let panel: { rule: jasmine.Spy; close: jasmine.Spy };
  const root = () => fixture.nativeElement as HTMLElement;
  const render = async (props: any) => {
    component.props = props;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const button = (text: string) => [...root().querySelectorAll('button')].find(b => b.textContent!.trim() === text)!;

  beforeEach(async () => {
    service = {
      getRulesConfig: jasmine.createSpy().and.resolveTo({
        edition: 4,
        allowedAttributes: [{ shortCode: 'mu', group: 'main' }, { shortCode: 'kl', group: 'main' }, { shortCode: 'lep' }],
        addableRuleTypes: {
          advantage: { cost: 'string', hasLevels: 'boolean' },
          skill: { attributeOne: 'string', attributeTwo: 'string', attributeThree: 'string', category: 'string', increaseFactor: 'string' },
          spell: { attributeOne: 'string', attributeTwo: 'string', attributeThree: 'string', cost: 'string', variants: 'string' },
        },
      }),
      getDynamicRules: jasmine.createSpy().and.returnValue(of([
        { id: '1', type: 'skill', name: 'A', category: 'Wissenstalente' }, { id: '2', type: 'skill', name: 'B', category: 'Wissenstalente' },
        { id: '3', type: 'spell', name: 'C', category: 'Form' },
      ])),
      store: jasmine.createSpy().and.resolveTo({ success: false }),
      getUsage: jasmine.createSpy().and.resolveTo({ used: false, people: null, enemies: null, combatants: null }),
      delete: jasmine.createSpy().and.resolveTo('deleted'),
    };
    lookup = { current: jasmine.createSpy().and.returnValue(null), back: jasmine.createSpy() };
    panel = { rule: jasmine.createSpy().and.returnValue(null), close: jasmine.createSpy() };
    await TestBed.configureTestingModule({
      declarations: [EditRuleComponent],
      imports: [ReactiveFormsModule, EditorStubDirective, UiTokenFieldComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: RulesService, useValue: service },
        { provide: LookupService, useValue: lookup },
        { provide: PanelService, useValue: panel },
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
    expect(root.querySelectorAll('.check select').length).toBe(3);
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

  it('picks the check from the attributes and reads old lower-case ones, keeping what it does not know', async () => {
    await render({ id: 'r', type: 'skill', name: 'Alt', attributeOne: 'kl', attributeTwo: 'XX', attributeThree: '', category: '', increaseFactor: 'A*' });
    const [first, second, third] = root().querySelectorAll<HTMLSelectElement>('.check select');
    expect([...first.options].map(option => option.textContent)).toEqual(['–', 'MU', 'KL']);
    expect([first.value, second.value, third.value]).toEqual(['KL', 'XX', '']);
    await component.save();
    expect(service['store'].calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({ attributeOne: 'KL', attributeTwo: 'XX', increaseFactor: 'A*' }));
  });

  it('suggests the categories of the same type and refuses one that was only typed', async () => {
    await render({ id: 'r', type: 'skill', name: 'Neu', category: '' });
    const field = root().querySelector<HTMLInputElement>('#rule-category')!;
    field.dispatchEvent(new Event('focus'));
    field.value = 'Wissenstalent';
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect([...root().querySelectorAll('[role=option]')].map(li => li.textContent!.replace(/\s+/g, ' ').trim()))
      .toEqual(['Wissenstalente 2 Talente', '„Wissenstalent“ als neue Kategorie anlegen ähnlich wie „Wissenstalente“']);
    expect(component.ruleForm.valid).toBeFalse();
  });

  it('cannot delete a rule in use; only the GM gets the number', async () => {
    service['getUsage'].and.resolveTo({ used: true, people: 3, enemies: 1, combatants: 0 });
    await render({ id: 'a', type: 'advantage', name: 'Begabung' });
    expect(button('Löschen').disabled).toBeTrue();
    expect(root().textContent).toContain('Wird noch verwendet: 3 Personen, 1 Gegner');
    service['getUsage'].and.resolveTo({ used: true, people: null, enemies: null, combatants: null });
    await component.ngOnInit();
    fixture.detectChanges();
    expect(root().querySelector('.usage')!.textContent).toBe('Wird noch verwendet');
  });

  it('cannot delete while the use is unknown, and offers no delete for a new rule', async () => {
    service['getUsage'].and.resolveTo(null);
    await render({ id: 'a', type: 'advantage', name: 'Begabung' });
    expect(button('Löschen').disabled).toBeTrue();
    fixture = TestBed.createComponent(EditRuleComponent);
    component = fixture.componentInstance;
    await render({});
    expect(button('Löschen')).toBeUndefined();
  });

  it('deletes with a second click and leaves the card of the deleted rule', async () => {
    lookup.current.and.returnValue({ type: 'rule', id: 'a' });
    panel.rule.and.returnValue({ ruleId: 'a' });
    const closed = spyOn(component.dismissPopover, 'emit');
    await render({ id: 'a', type: 'advantage', name: 'Begabung' });
    button('Löschen').click();
    fixture.detectChanges();
    expect(service['delete']).not.toHaveBeenCalled();
    button('Wirklich löschen').click();
    await fixture.whenStable();
    expect(service['delete']).toHaveBeenCalledOnceWith('a');
    expect(lookup.back).toHaveBeenCalled();
    expect(closed).toHaveBeenCalledOnceWith(true);
    expect(panel.close).toHaveBeenCalled();
  });

  it('stays open when someone got the rule meanwhile', async () => {
    service['delete'].and.resolveTo('used');
    const closed = spyOn(component.dismissPopover, 'emit');
    await render({ id: 'a', type: 'advantage', name: 'Begabung' });
    await component.delete();
    await component.delete();
    expect(closed).not.toHaveBeenCalled();
    expect(component.error()).toBe('Die Regel wird inzwischen verwendet.');
    expect(service['getUsage']).toHaveBeenCalledTimes(2);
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
