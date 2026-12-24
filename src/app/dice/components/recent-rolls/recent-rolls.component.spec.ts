import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import { of } from 'rxjs';

import { RecentRollsComponent } from './recent-rolls.component';
import { DiceRollerService } from '../../services/dice-roller.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { DEFAULT_COMBAT_ROLL_RULES } from '../../../combat/attack-rolls';
import { RollType } from '../../enums/roll-type.enum';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

registerLocaleData(localeDe, 'de-DE');

describe('RecentRollsComponent', () => {
  let component: RecentRollsComponent;
  let fixture: ComponentFixture<RecentRollsComponent>;
  const base = { isPrivate: false, owner: 'u', created: new Date(), combatantId: 'c1' };

  async function setup(rolls: any[], pointsLeft = 5) {
    await TestBed.configureTestingModule({
      declarations: [RecentRollsComponent],
      providers: [
        ...createComponentTestProviders(),
        {
          provide: EnemySchemaService,
          useValue: { getCombatRollRules: () => Promise.resolve(DEFAULT_COMBAT_ROLL_RULES) },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    const dice = TestBed.inject(DiceRollerService);
    spyOn(dice, 'getRecentRolls').and.returnValue(of(rolls));
    // The shared mock has no check validation; talent rows need it.
    Object.assign(dice, { validateSkillCheck: () => pointsLeft, validateSkill5Check: () => pointsLeft });
    fixture = TestBed.createComponent(RecentRollsComponent);
    component = fixture.componentInstance;
    component.amount = 5;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('should create', async () => {
    await setup([]);
    expect(component).toBeTruthy();
  });

  it('shows an attack with its result', async () => {
    await setup([{
      ...base, id: 'r1', type: RollType.Attack, name: 'Dreizack', attribute: 21, modifier: 2,
      roll: 12, confirmation: null, hitLocation: null,
    }]);
    expect(fixture.nativeElement.textContent).toContain('Dreizack: AT 21 (+2) gewürfelt 12 – Erfolg');
  });

  it('shows a failed parry without a zero modifier', async () => {
    await setup([{
      ...base, id: 'r1', type: RollType.Parry, name: 'Schild', attribute: 10, modifier: 0,
      roll: 15, confirmation: null, hitLocation: null,
    }]);
    expect(fixture.nativeElement.textContent).toContain('Schild: PA 10 gewürfelt 15 – Misserfolg');
  });

  it('shows weapon damage', async () => {
    await setup([{
      ...base, id: 'r2', type: RollType.Damage, name: 'Dreizack', expression: '1W6+7', total: 9,
      modifier: 1, targetCombatantId: null, damageStatus: null, damageApplied: null,
    }]);
    expect(fixture.nativeElement.textContent).toContain('Dreizack: 9 TP (1W6+7)');
  });

  it('shows an initiative roll with its total', async () => {
    await setup([{ ...base, id: 'r3', type: RollType.Dice, name: 'Initiative', expression: '16+1W6', total: 20 }]);
    expect(fixture.nativeElement.textContent).toContain('Initiative: 20 (16+1W6)');
  });

  // The house rule: +N is easier. Attribute and edition 4 talent rolls store
  // the old convention (positive = harder), so the history shows them negated.
  it('shows an attribute modifier as an Erleichterung', async () => {
    await setup([{ ...base, id: 'r1', type: RollType.Attribute, name: 'Mut', attribute: 12, modifier: -3, roll: 10 }]);
    expect(fixture.nativeElement.textContent).toContain('Mut-Probe (+3)');
  });

  it('shows an edition 4 talent modifier as an Erleichterung', async () => {
    await setup([{ ...base, id: 'r1', type: RollType.Skill, name: 'Mechanik', attributes: [15, 15, 15],
      rolls: [4, 12, 9], skillPoints: 23, modifier: 2 }]);
    expect(fixture.nativeElement.textContent).toContain('Mechanik-Probe (-2)');
  });

  it('shows an edition 5 talent modifier as stored', async () => {
    await setup([{ ...base, id: 'r1', type: RollType.Skill5, name: 'Mechanik', attributes: [15, 15, 15],
      rolls: [4, 12, 9], skillPoints: 12, modifier: 3 }]);
    expect(fixture.nativeElement.textContent).toContain('Mechanik-Probe (+3)');
  });

  it('counts an edition 5 check with 0 FP left as a success, as DSA 5 does', async () => {
    await setup([{ ...base, id: 'r1', type: RollType.Skill5, name: 'Mechanik', attributes: [10, 10, 10],
      rolls: [12, 12, 10], skillPoints: 4, modifier: 0 }], 0);
    expect(fixture.nativeElement.textContent).toContain('Erfolg!');
  });

  it('counts an edition 4 check with nothing left as failed', async () => {
    await setup([{ ...base, id: 'r1', type: RollType.Skill, name: 'Mechanik', attributes: [10, 10, 10],
      rolls: [14, 14, 10], skillPoints: 4, modifier: 0 }], -4);
    expect(fixture.nativeElement.textContent).toContain('Verkackt!');
  });
});
