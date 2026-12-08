import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';

import { AttackRollComponent } from './attack-roll.component';
import { DiceRollerService } from '../../../dice/services/dice-roller.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { RulesService } from '../../../rules/services/rules.service';
import { DEFAULT_COMBAT_ROLL_RULES } from '../../attack-rolls';

describe('AttackRollComponent', () => {
  let fixture: ComponentFixture<AttackRollComponent>;
  let component: AttackRollComponent;
  let dice: jasmine.SpyObj<DiceRollerService>;
  let hitLocations: Record<string, string>;

  const attack = { id: 'a1', name: 'Dreizack', at: 21, pa: 12, tp: '1W6+7' };
  const query = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector);
  const text = () => fixture.nativeElement.textContent as string;
  const settle = async () => { await fixture.whenStable(); fixture.detectChanges(); };

  async function create() {
    fixture = TestBed.createComponent(AttackRollComponent);
    component = fixture.componentInstance;
    component.props = { combatant: { id: 'c1', name: 'Ork 1', stats: { attacks: [attack] } } as any, combatants: [] };
    fixture.detectChanges();
    await settle();
  }

  beforeEach(async () => {
    hitLocations = {};
    dice = jasmine.createSpyObj('DiceRollerService', ['rollCheck', 'rollConfirmation', 'setHitLocation', 'rollWeaponDamage']);
    dice.setHitLocation.and.resolveTo();
    await TestBed.configureTestingModule({
      declarations: [AttackRollComponent],
      imports: [FormsModule],
      providers: [
        { provide: DiceRollerService, useValue: dice },
        { provide: EnemySchemaService, useValue: { getCombatRollRules: () => Promise.resolve(DEFAULT_COMBAT_ROLL_RULES) } },
        { provide: RulesService, useValue: { getRulesConfig: () => Promise.resolve({ hitLocations }) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  it('rolls an attack with the Erschwernis and shows the success', async () => {
    dice.rollCheck.and.resolveTo({ id: 'r1', roll: 10 });
    await create();
    component.difficulty = 2;
    query('.attack-at').click();
    await settle();
    expect(dice.rollCheck).toHaveBeenCalledWith('attack', 'c1', 'Dreizack', 21, 2);
    expect(text()).toContain('Erfolg');
  });

  it('offers a confirmation for a fumble and reports it', async () => {
    dice.rollCheck.and.resolveTo({ id: 'r1', roll: 20 });
    dice.rollConfirmation.and.resolveTo(20);
    await create();
    query('.attack-at').click();
    await settle();
    expect(text()).toContain('Patzer');
    query('.confirm').click();
    await settle();
    expect(dice.rollConfirmation).toHaveBeenCalledWith('r1');
    expect(text()).toContain('Patzer nicht bestätigt');
  });

  it('rolls a hit zone for a hit and stores it', async () => {
    hitLocations = { '7': 'Brust' };
    spyOn(Math, 'random').and.returnValue(0.32); // ceil(6.4) = 7
    dice.rollCheck.and.resolveTo({ id: 'r1', roll: 10 });
    await create();
    query('.attack-at').click();
    await settle();
    expect(dice.setHitLocation).toHaveBeenCalledWith('r1', 'Brust');
    expect(text()).toContain('Brust');
  });

  it('rolls no zone without hit locations', async () => {
    dice.rollCheck.and.resolveTo({ id: 'r1', roll: 10 });
    await create();
    query('.attack-at').click();
    await settle();
    expect(dice.setHitLocation).not.toHaveBeenCalled();
  });

  it('rolls weapon damage with the TP modifier and shows the total', async () => {
    dice.rollWeaponDamage.and.resolveTo({ id: 'd1', total: 11 });
    await create();
    component.damageModifier = 1;
    query('.attack-tp').click();
    await settle();
    expect(dice.rollWeaponDamage).toHaveBeenCalledWith('c1', 'Dreizack', '1W6+7', 1);
    expect(text()).toContain('11');
  });

  it('shows an error when the roll cannot be saved', async () => {
    dice.rollCheck.and.rejectWith(new Error('x'));
    await create();
    query('.attack-at').click();
    await settle();
    expect(text()).toContain('Wurf konnte nicht gespeichert werden.');
  });

  it('hides the buttons of missing values', async () => {
    await create();
    component.props = { combatant: { id: 'c1', name: 'X', stats: { attacks: [{ id: 'a', name: 'Fuß', tp: '1W6' }] } } as any, combatants: [] };
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(query('.attack-at')).toBeNull();
    expect(query('.attack-pa')).toBeNull();
    expect(query('.attack-tp')).toBeTruthy();
  });
});
