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

  async function setup(rolls: any[]) {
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
});
