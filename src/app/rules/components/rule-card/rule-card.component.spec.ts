import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject, of } from 'rxjs';
import { RuleCardComponent } from './rule-card.component';
import { AuthService } from '../../../core/services/auth.service';
import { PanelService } from '../../../core/services/panel.service';
import { PeopleService } from '../../../people/services/people.service';
import { RulesService } from '../../services/rules.service';
import { CheckRollService } from '../../../shared/services/check-roll.service';
import { EditRuleComponent } from '../edit-rule/edit-rule.component';

describe('RuleCardComponent', () => {
  let fixture: ComponentFixture<RuleCardComponent>;
  let root: HTMLElement;
  const skill = { id: 's', name: 'Alchimie', type: 'skill', category: 'Handwerk',
    attributeOne: 'mu', attributeTwo: 'kl', attributeThree: 'ff', increaseFactor: 'B' };
  const advantage = { id: 'a', name: 'Begabung', type: 'advantage', cost: '5 GP', rules: 'Text' };
  const own = { id: 'a1', name: 'Alrik Beispiel', owner: 'player', skills: [{ id: 's', value: 0 }],
    advantages: [{ id: 'a', details: 'Mechanik' }] };
  const shared = { id: 'b1', name: 'Berta Beispiel', owner: 'other', skills: [{ id: 's', value: 12 }] };
  const dead = { id: 'd1', name: 'Dora Beispiel', owner: 'other', deathLegacy: 'gestern', skills: [{ id: 's', value: 9 }] };
  const user = new BehaviorSubject({ id: 'player', isGM: false, viewStats: false });

  beforeEach(() => {
    user.next({ id: 'player', isGM: false, viewStats: false });
    TestBed.configureTestingModule({
      declarations: [RuleCardComponent],
      providers: [
        { provide: AuthService, useValue: { user$: user } },
        { provide: PeopleService, useValue: { getPeople: () => of([own, shared, dead]) } },
        { provide: RulesService, useValue: { getDynamicRules: () => of([skill, advantage]) } },
        { provide: CheckRollService, useValue: {} },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(RuleCardComponent);
    fixture.componentRef.setInput('ruleId', 's');
    fixture.componentRef.setInput('personId', 'a1');
    root = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('aligns the shared check with properties and shows zero', () => {
    expect(root.querySelector('dl dd.te-attribute-check').textContent).toBe('MU|KL|FF');
    expect(root.querySelector('dl').textContent).toContain('SteigerungB');
    expect(root.querySelector('.character strong').textContent).toBe('0');
  });

  it('updates holders and the current character when permissions change', () => {
    fixture.componentRef.setInput('personId', 'b1');
    fixture.detectChanges();
    expect(root.textContent).not.toContain('Berta');
    expect(root.textContent).toContain('Bei · 1');
    user.next({ ...user.value, viewStats: true });
    fixture.detectChanges();
    expect(root.textContent).toContain('Bei · 2');
    expect(root.querySelector('.character').textContent).toContain('Berta');
    expect(root.textContent).not.toContain('Berta Beispiel');
    user.next({ ...user.value, viewStats: false, isGM: true });
    fixture.detectChanges();
    expect(root.textContent).toContain('Berta Beispiel');
    user.next({ ...user.value, isGM: false });
    fixture.detectChanges();
    expect(root.querySelector('.character')).toBeNull();
    expect(root.textContent).not.toContain('Berta');
  });

  it('leaves the dead out of "Bei" until "Tote zeigen" is ticked', () => {
    user.next({ ...user.value, isGM: true });
    fixture.detectChanges();
    expect(root.textContent).toContain('Bei · 2');
    expect(root.textContent).not.toContain('Dora');
    const toggle = root.querySelector<HTMLInputElement>('.holders-head input[type="checkbox"]')!;
    expect(toggle.checked).toBeFalse();
    toggle.click();
    fixture.detectChanges();
    expect(root.textContent).toContain('Bei · 3');
    const row = Array.from(root.querySelectorAll('.holder')).find(holder => holder.textContent!.includes('Dora'))!;
    expect(row.querySelector('app-icon[name="skull"]')?.getAttribute('aria-label')).toBe('Verstorben');
  });

  it('offers no toggle when no holder the viewer sees is dead', () => {
    expect(root.textContent).not.toContain('Dora');
    expect(root.querySelector('.holders-head input')).toBeNull();
  });

  it('shows the chosen detail and rule text instead of the empty state', () => {
    fixture.componentRef.setInput('ruleId', 'a');
    fixture.detectChanges();
    expect(root.querySelector('.character').textContent).toContain('gewählt: Mechanik');
    expect(root.querySelector('app-markdown')).toBeTruthy();
    expect(root.querySelector('.empty')).toBeNull();
  });

  it('opens the existing rule editor to add missing text', () => {
    const panel = TestBed.inject(PanelService);
    panel.openRule('s', 'a1', false);
    root.querySelector<HTMLButtonElement>('.empty button').click();
    expect(panel.content()).toEqual(jasmine.objectContaining({ component: EditRuleComponent, props: skill }));
    panel.close();
    expect(panel.rule()?.ruleId).toBe('s');
  });
});
