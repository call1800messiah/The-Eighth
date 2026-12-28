import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, Subject } from 'rxjs';

import { AuthService } from '../../core/services/auth.service';
import { EnemySchemaService } from '../../core/services/enemy-schema.service';
import { ToastService } from '../../core/services/toast.service';
import { DiceRollerService } from '../../dice/services/dice-roller.service';
import { RulesService } from '../../rules/services/rules.service';
import { CheckRollService } from '../../shared/services/check-roll.service';
import { DEFAULT_COMBAT_ROLL_RULES } from '../attack-rolls';
import { AttackRollService } from './attack-roll.service';
import { DamageRequestService } from './damage-request.service';

describe('AttackRollService', () => {
  const attacker = { key: 'p1', combatantId: 'c1' };
  const spear = { id: 'a', name: 'Speer', at: 11, pa: 9, tp: '1W6+4' };
  const target = { id: 'c2', attributes: [], stats: { rs: 3 } } as any;
  let service: AttackRollService;
  let dice: any;
  let requests: any;
  let toast: any;
  let user$: BehaviorSubject<any>;
  let answer$: Subject<any>;
  let rules: any;

  beforeEach(() => {
    user$ = new BehaviorSubject<any>({ id: 'gm' });
    answer$ = new Subject();
    rules = DEFAULT_COMBAT_ROLL_RULES;
    dice = {
      rollCheck: jasmine.createSpy().and.resolveTo({ id: 'check', roll: 14 }),
      rollConfirmation: jasmine.createSpy().and.resolveTo(5),
      rollWeaponDamage: jasmine.createSpy().and.resolveTo({ id: 'dmg', total: 10 }),
      setHitLocation: jasmine.createSpy().and.resolveTo(undefined),
    };
    requests = {
      send: jasmine.createSpy().and.resolveTo(true),
      apply: jasmine.createSpy().and.resolveTo(null),
      watchRoll: jasmine.createSpy().and.returnValue(answer$),
    };
    toast = { show: jasmine.createSpy() };
    TestBed.configureTestingModule({
      providers: [
        { provide: AuthService, useValue: { user$ } },
        { provide: DiceRollerService, useValue: dice },
        { provide: DamageRequestService, useValue: requests },
        { provide: ToastService, useValue: toast },
        { provide: RulesService, useValue: { getRulesConfig: () => Promise.resolve({ hitLocations: {} }) } },
        { provide: EnemySchemaService, useValue: { getCombatRollRules: async () => rules } },
      ],
    });
    service = TestBed.inject(AttackRollService);
  });

  it('uses the easier modifier for AT exactly once', async () => {
    const checks = TestBed.inject(CheckRollService);
    checks.setModifier(3);
    await service.check(attacker, spear, 'attack');
    expect(dice.rollCheck).toHaveBeenCalledWith('attack', 'c1', 'Speer', 11, -3);
    expect(checks.modifier()).toBe(0);
    expect(service.state('p1').check?.result.success).toBeTrue();
    expect(checks.lastRoll()?.success).toBeTrue();
  });

  it('rolls a parry against PA', async () => {
    await service.check(attacker, spear, 'parry');
    expect(dice.rollCheck.calls.mostRecent().args.slice(0, 4)).toEqual(['parry', 'c1', 'Speer', 9]);
    expect(service.state('p1').check?.outcome).toBe('Misslungen');
  });

  it('offers the confirmation of a fumble and reports it', async () => {
    dice.rollCheck.and.resolveTo({ id: 'check', roll: 20 });
    await service.check(attacker, spear, 'attack');
    expect(service.state('p1').check?.needsConfirmation).toBeTrue();
    await service.confirm('p1');
    expect(dice.rollConfirmation).toHaveBeenCalledOnceWith('check');
    expect(service.state('p1').check?.outcome).toBe('Patzer nicht bestätigt');
    expect(service.state('p1').check?.needsConfirmation).toBeFalse();
  });

  it('can be confirmed again when saving fails', async () => {
    spyOn(console, 'error');
    dice.rollCheck.and.resolveTo({ id: 'check', roll: 1 });
    dice.rollConfirmation.and.rejectWith(new Error('network'));
    await service.check(attacker, spear, 'attack');
    await service.confirm('p1');
    expect(service.state('p1').check?.needsConfirmation).toBeTrue();
    expect(service.busy()).toBeFalse();
    expect(toast.show).toHaveBeenCalled();
  });

  it('is final when the rules ask for no confirmation', async () => {
    rules = { ...rules, fumble: { ...rules.fumble, confirm: false } };
    dice.rollCheck.and.resolveTo({ id: 'check', roll: 20 });
    await service.check(attacker, spear, 'attack');
    expect(service.state('p1').check?.needsConfirmation).toBeFalse();
  });

  it('takes the GM\'s damage off at once, less the armor', async () => {
    await service.damage(attacker, spear, 2);
    expect(dice.rollWeaponDamage).toHaveBeenCalledWith('c1', 'Speer', '1W6+4', 2);
    await service.dealTo('p1', target, 'Ork', true);
    expect(requests.send).toHaveBeenCalledWith('dmg', 'c2');
    expect(requests.apply).toHaveBeenCalledWith('dmg', 7);
    expect(service.state('p1').damage).toEqual(jasmine.objectContaining({ status: 'applied', applied: 7, targetName: 'Ork' }));
  });

  it('waits for the GM\'s answer to a player\'s damage', async () => {
    await service.damage(attacker, spear, 0);
    await service.dealTo('p1', target, 'Ork', false);
    expect(requests.apply).not.toHaveBeenCalled();
    expect(service.state('p1').damage?.status).toBe('pending');
    answer$.next({ damageStatus: 'applied', damageApplied: 4 });
    expect(service.state('p1').damage).toEqual(jasmine.objectContaining({ status: 'applied', applied: 4 }));
  });

  it('sends damage only once', async () => {
    await service.damage(attacker, spear, 0);
    await service.dealTo('p1', target, 'Ork', false);
    await service.dealTo('p1', target, 'Ork', false);
    expect(requests.send).toHaveBeenCalledTimes(1);
  });

  it('keeps the damage as a request when it cannot be taken off', async () => {
    requests.apply.and.resolveTo('kaputt');
    await service.damage(attacker, spear, 0);
    await service.dealTo('p1', target, 'Ork', true);
    expect(service.state('p1').damage?.status).toBe('pending');
    expect(toast.show).toHaveBeenCalled();
  });

  it('forgets the rolls when the user changes', async () => {
    await service.damage(attacker, spear, 0);
    user$.next({ id: 'other' });
    expect(service.state('p1').damage).toBeNull();
  });
});
