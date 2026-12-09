import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BehaviorSubject } from 'rxjs';

import { AttackRollComponent } from './attack-roll.component';
import { DamageRequestService } from '../../services/damage-request.service';
import { DiceRollerService } from '../../../dice/services/dice-roller.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { RulesService } from '../../../rules/services/rules.service';
import { DEFAULT_COMBAT_ROLL_RULES } from '../../attack-rolls';

describe('AttackRollComponent', () => {
  let fixture: ComponentFixture<AttackRollComponent>;
  let component: AttackRollComponent;
  let dice: jasmine.SpyObj<DiceRollerService>;
  let hitLocations: Record<string, string>;
  let requests: jasmine.SpyObj<DamageRequestService>;
  let watched: BehaviorSubject<any>;
  const target = { id: 'c2', name: 'Elf', active: true, attributes: [{ type: 'lep', current: 5, max: 5 }] };

  const attack = { id: 'a1', name: 'Dreizack', at: 21, pa: 12, tp: '1W6+7' };
  const query = (selector: string): HTMLElement => fixture.nativeElement.querySelector(selector);
  const text = () => fixture.nativeElement.textContent as string;
  const settle = async () => { await fixture.whenStable(); fixture.detectChanges(); };

  async function create() {
    fixture = TestBed.createComponent(AttackRollComponent);
    component = fixture.componentInstance;
    component.props = { combatant: { id: 'c1', name: 'Ork 1', stats: { attacks: [attack] } } as any, combatants: [{ id: 'c1' } as any, target as any] };
    fixture.detectChanges();
    await settle();
  }

  beforeEach(async () => {
    hitLocations = {};
    dice = jasmine.createSpyObj('DiceRollerService', ['rollCheck', 'rollConfirmation', 'setHitLocation', 'rollWeaponDamage']);
    dice.setHitLocation.and.resolveTo();
    watched = new BehaviorSubject<any>(null);
    requests = jasmine.createSpyObj('DamageRequestService', ['send', 'watchRoll', 'targetsFor']);
    requests.targetsFor.and.returnValue([target as any]);
    requests.send.and.resolveTo(true);
    requests.watchRoll.and.returnValue(watched);
    await TestBed.configureTestingModule({
      declarations: [AttackRollComponent],
      imports: [FormsModule],
      providers: [
        { provide: DiceRollerService, useValue: dice },
        { provide: DamageRequestService, useValue: requests },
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

  it('stores one roll for a double click', async () => {
    let release: (v: { id: string; roll: number }) => void;
    dice.rollCheck.and.returnValue(new Promise(resolve => { release = resolve; }));
    await create();
    component.check(attack, 'attack');
    component.check(attack, 'attack');
    release({ id: 'r1', roll: 10 });
    await settle();
    expect(dice.rollCheck).toHaveBeenCalledTimes(1);
  });

  it('keeps the outcome and shows an error when the zone write fails', async () => {
    hitLocations = { '7': 'Brust' };
    spyOn(Math, 'random').and.returnValue(0.32);
    dice.rollCheck.and.resolveTo({ id: 'r1', roll: 10 });
    dice.setHitLocation.and.rejectWith(new Error('x'));
    await create();
    query('.attack-at').click();
    await settle();
    expect(text()).toContain('Erfolg');
    expect(text()).toContain('Wurf konnte nicht gespeichert werden.');
  });

  it('confirms a critical', async () => {
    dice.rollCheck.and.resolveTo({ id: 'r1', roll: 1 });
    dice.rollConfirmation.and.resolveTo(5);
    await create();
    query('.attack-at').click();
    await settle();
    query('.confirm').click();
    await settle();
    expect(text()).toContain('bestätigt');
    expect(text()).not.toContain('nicht bestätigt');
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

  async function rollAndPickTarget() {
    dice.rollWeaponDamage.and.resolveTo({ id: 'd1', total: 11 });
    await create();
    query('.attack-tp').click();
    await settle();
    query('.target').click();
    await settle();
  }

  it('offers targets after a damage roll and sends the request', async () => {
    await rollAndPickTarget();
    expect(requests.send).toHaveBeenCalledWith('d1', 'c2');
    expect(requests.watchRoll).toHaveBeenCalledWith('d1');
    expect(text()).toContain('Wartet auf SL');
  });

  it('shows the applied damage', async () => {
    await rollAndPickTarget();
    watched.next({ damageStatus: 'applied', damageApplied: 9 });
    await settle();
    expect(text()).toContain('Angewendet: 9 SP');
  });

  it('shows a rejected request', async () => {
    await rollAndPickTarget();
    watched.next({ damageStatus: 'rejected', damageApplied: null });
    await settle();
    expect(text()).toContain('Abgelehnt');
  });

  it('keeps the target choice open when sending fails', async () => {
    requests.send.and.resolveTo(false);
    await rollAndPickTarget();
    expect(text()).toContain('Anfrage konnte nicht gesendet werden.');
    expect(query('.target')).not.toBeNull();
    expect(text()).not.toContain('Wartet auf SL');
  });

  it('ignores the answer to a replaced roll', async () => {
    await rollAndPickTarget();
    const old = watched;
    watched = new BehaviorSubject<any>(null);
    requests.watchRoll.and.returnValue(watched);
    dice.rollWeaponDamage.and.resolveTo({ id: 'd2', total: 5 });
    query('.attack-tp').click();
    await settle();
    expect(old.observed).toBeFalse();
    old.next({ damageStatus: 'applied', damageApplied: 9 });
    await settle();
    expect(text()).not.toContain('Angewendet');
    expect(text()).not.toContain('Wartet auf SL');
  });

  it('stops watching when destroyed', async () => {
    await rollAndPickTarget();
    expect(watched.observed).toBeTrue();
    fixture.destroy();
    expect(watched.observed).toBeFalse();
  });
});
