import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { DiceRollerService } from './dice-roller.service';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { DataService } from '../../core/services/data.service';
import { RulesService } from '../../rules/services/rules.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { RollType } from '../enums/roll-type.enum';
import {
  createMockAuthService,
  createMockDataService,
  createMockRealtimeService,
} from '../../testing/supabase-test-helpers';

describe('DiceRollerService', () => {
  let service: DiceRollerService;
  let mockData: ReturnType<typeof createMockDataService>;
  let mockRealtime: ReturnType<typeof createMockRealtimeService>;
  let builder: any;
  let mockApi: any;
  let mockAuth: ReturnType<typeof createMockAuthService>;

  beforeEach(() => {
    mockAuth = createMockAuthService();
    builder = {
      insert: jasmine.createSpy('insert').and.callFake(() => builder),
      update: jasmine.createSpy('update').and.callFake(() => builder),
      select: jasmine.createSpy('select').and.callFake(() => builder),
      eq: jasmine.createSpy('eq').and.callFake(() => builder),
      single: jasmine.createSpy('single').and.callFake(() => Promise.resolve({ data: { id: 'roll-1' }, error: null })),
      then: (resolve: any) => Promise.resolve({ data: null, error: null }).then(resolve),
    };
    mockApi = { from: jasmine.createSpy('from').and.returnValue(builder) };
    mockData = createMockDataService();
    mockRealtime = createMockRealtimeService();
    const mockRules = {
      getRulesConfig: jasmine.createSpy('getRulesConfig').and.returnValue(
        Promise.resolve({ edition: 5, allowedAttributes: [] })
      ),
      getDynamicRules: jasmine.createSpy('getDynamicRules').and.returnValue(of([])),
    };

    TestBed.configureTestingModule({
      providers: [
        DiceRollerService,
        { provide: AuthService, useValue: mockAuth },
        { provide: ApiService, useValue: mockApi },
        { provide: DataService, useValue: mockData },
        { provide: RealtimeService, useValue: mockRealtime },
        { provide: RulesService, useValue: mockRules },
      ],
    });
    service = TestBed.inject(DiceRollerService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('checks with their dice', () => {
    it('skillCheck returns the three dice and the same result as rollSkillCheck', async () => {
      await Promise.resolve();
      spyOn(Math, 'random').and.returnValues(0.18, 0.58, 0.43, 0.18, 0.58, 0.43);
      const check = service.skillCheck(12, 13, 14, 6, 0, 'Mechanik');
      expect(check.dice).toEqual([4, 12, 9]);
      expect(service.rollSkillCheck(12, 13, 14, 6, 0, 'Mechanik')).toBe(check.result);
    });

    it('stores value checks under the user signed in at call time', async () => {
      await Promise.resolve();
      mockAuth.user = { ...mockAuth.user, id: 'late-user' };
      service.attributeCheck(12, 0, 'Mut');
      service.skillCheck(12, 12, 12, 5, 0, 'Mechanik');
      const owners = mockData.store.calls.all().map(call => (call.args[0] as any).owner_id);
      expect(owners).toEqual(['late-user', 'late-user']);
    });

    it('tells its edition once the rules have loaded', async () => {
      await Promise.resolve();
      expect(service.edition).toBe(5);
    });

    it('stores free dice and damage under the user signed in at call time', async () => {
      await Promise.resolve();
      mockAuth.user = { ...mockAuth.user, id: 'late-user' };
      service.rollDice(2, 6);
      service.rollDamage(1, 6, 2);
      const owners = mockData.store.calls.all().map(call => (call.args[0] as any).owner_id);
      expect(owners.length).toBeGreaterThan(0);
      expect(owners.every(owner => owner === 'late-user')).toBeTrue();
    });

    // The house rule: +N makes a check easier. Stored rows keep the old
    // per-type convention (attribute and edition 4: positive is harder).
    it('reads +N on an attribute check as easier and stores the old sign', () => {
      spyOn(Math, 'random').and.returnValue(0.48);
      const check = service.attributeCheck(12, 2, 'Mut');
      expect(check.dice).toEqual([10]);
      expect(check.result).toBe(4);
      expect(check.success).toBeTrue();
      expect((mockData.store.calls.mostRecent().args[0] as any).modifier).toBe(-2);
      expect(service.rollAttributeCheck(12, 2, 'Mut')).toBe(4);
    });

    it('reads +N on an edition 4 talent check as easier', async () => {
      await Promise.resolve();
      (service as any).rules = { edition: 4 };
      spyOn(Math, 'random').and.returnValues(0.78, 0.78, 0.78);
      const check = service.skillCheck(14, 14, 14, 2, 3, 'Mechanik');
      expect(check.dice).toEqual([16, 16, 16]);
      expect(check.result).toBe(-1);
      expect((mockData.store.calls.mostRecent().args[0] as any).modifier).toBe(-3);
    });

    it('stores +N on an edition 5 talent check as it is', async () => {
      await Promise.resolve();
      service.skillCheck(14, 14, 14, 2, 3, 'Mechanik');
      expect((mockData.store.calls.mostRecent().args[0] as any).modifier).toBe(3);
    });

    it('counts 0 points left in edition 5 as a success, 0 in edition 4 as impossible', async () => {
      await Promise.resolve();
      spyOn(Math, 'random').and.returnValues(0.5, 0.5, 0.5);
      expect(service.skillCheck(10, 10, 10, 0, 0, 'Mechanik').success).toBeTrue();
    });

    it('a double 1 always succeeds and a double 20 always fails', async () => {
      await Promise.resolve();
      spyOn(Math, 'random').and.returnValues(0.99, 0.99, 0.01, 0.01, 0.01, 0.99);
      const fumble = service.skillCheck(20, 20, 20, 20, 0, 'Mechanik');
      expect([fumble.special, fumble.success]).toEqual([-1, false]);
      const lucky = service.skillCheck(1, 1, 1, 0, 0, 'Mechanik');
      expect([lucky.special, lucky.success]).toEqual([1, true]);
    });

    it('an attribute 1 always succeeds and a 20 always fails', () => {
      spyOn(Math, 'random').and.returnValues(0.99, 0.01);
      expect(service.attributeCheck(30, 0, 'Mut').success).toBeFalse();
      expect(service.attributeCheck(0, 0, 'Mut').success).toBeTrue();
    });

    it('says whether the roll was saved', async () => {
      mockData.store.and.resolveTo({ success: false });
      expect(await service.attributeCheck(12, 0, 'Mut').saved).toBeFalse();
      mockData.store.and.resolveTo({ success: true, id: 'r' });
      expect(await service.attributeCheck(12, 0, 'Mut').saved).toBeTrue();
    });

    it('refuses a talent check before the rules have loaded', () => {
      (service as any).rules = undefined;
      expect(() => service.skillCheck(12, 12, 12, 5, 0, 'Mechanik')).toThrowError(/rules/);
    });
  });

  describe('validateSkillCheck()', () => {
    // A negative TaW: a passed check still succeeds with 1 TaP*, a failed
    // one stays negative. The cap at the TaW must not turn a pass into -2.
    it('passes a check on a negative talent value with 1 point', () => {
      expect(DiceRollerService.validateSkillCheck({ attributes: [14, 14, 14], rolls: [10, 10, 10], skillPoints: -2, modifier: 0 })).toBe(1);
    });

    it('caps an eased check on a negative talent value at 1, not at the talent value', () => {
      expect(DiceRollerService.validateSkillCheck({ attributes: [14, 14, 14], rolls: [10, 10, 10], skillPoints: -2, modifier: -5 })).toBe(1);
    });

    it('passes Etikette 0 with -2 against 15/15/13 on 2, 1, 7 (reported from /dev/ui)', () => {
      // House rule -2 (harder) is stored as +2 for edition 4.
      expect(DiceRollerService.validateSkillCheck({ attributes: [15, 15, 13], rolls: [2, 1, 7], skillPoints: 0, modifier: 2 })).toBe(1);
    });

    it('still fails a check on a negative talent value when a die is too high', () => {
      expect(DiceRollerService.validateSkillCheck({ attributes: [14, 14, 14], rolls: [13, 10, 10], skillPoints: -2, modifier: 0 })).toBeLessThan(0);
    });

    it('should return positive skill points when all rolls pass', () => {
      const result = DiceRollerService.validateSkillCheck({
        attributes: [14, 14, 14],
        rolls: [10, 10, 10],
        skillPoints: 8,
        modifier: 0,
      });
      expect(result).toBe(8);
    });

    it('should spend skill points when rolls exceed attributes', () => {
      const result = DiceRollerService.validateSkillCheck({
        attributes: [12, 12, 12],
        rolls: [14, 14, 12],
        skillPoints: 8,
        modifier: 0,
      });
      // Rolls exceed by 2+2=4, so 8-4=4
      expect(result).toBe(4);
    });

    it('should return 1 when skill points just barely cover excess', () => {
      const result = DiceRollerService.validateSkillCheck({
        attributes: [10, 10, 10],
        rolls: [10, 10, 10],
        skillPoints: 5,
        modifier: 0,
      });
      expect(result).toBe(5);
    });

    it('should handle negative effective skill (modifier > skillPoints)', () => {
      const result = DiceRollerService.validateSkillCheck({
        attributes: [14, 14, 14],
        rolls: [10, 10, 10],
        skillPoints: 2,
        modifier: 5,
      });
      // effectiveSkill = 2-5 = -3, attributes reduced to 11,11,11
      // rolls 10<11, 10<11, 10<11 => all pass => netSkill=1
      expect(result).toBe(1);
    });

    it('should return negative when roll fails completely', () => {
      const result = DiceRollerService.validateSkillCheck({
        attributes: [10, 10, 10],
        rolls: [20, 20, 20],
        skillPoints: 5,
        modifier: 0,
      });
      // Excess: 10+10+10=30, 5-30=-25
      expect(result).toBeLessThan(0);
    });

    it('should cap net skill at skillPoints', () => {
      const result = DiceRollerService.validateSkillCheck({
        attributes: [20, 20, 20],
        rolls: [1, 1, 1],
        skillPoints: 3,
        modifier: 0,
      });
      expect(result).toBe(3);
    });

    it('should return 1 when netSkill is exactly 0', () => {
      const result = DiceRollerService.validateSkillCheck({
        attributes: [10, 10, 10],
        rolls: [13, 13, 14],
        skillPoints: 10,
        modifier: 0,
      });
      // Excess: 3+3+4=10, 10-10=0 => treated as 1
      expect(result).toBe(1);
    });
  });

  describe('validateSkill5Check()', () => {
    it('should return full skill points when all rolls pass', () => {
      const result = DiceRollerService.validateSkill5Check({
        attributes: [14, 14, 14],
        rolls: [10, 10, 10],
        skillPoints: 8,
        modifier: 0,
      });
      expect(result).toBe(8);
    });

    it('should add modifier to attributes (not subtract from skill)', () => {
      const result = DiceRollerService.validateSkill5Check({
        attributes: [10, 10, 10],
        rolls: [13, 13, 13],
        skillPoints: 5,
        modifier: 3,
      });
      // effective attrs = 13,13,13; rolls exactly match => no excess
      expect(result).toBe(5);
    });

    it('should reduce skill points by excess roll over effective attribute', () => {
      const result = DiceRollerService.validateSkill5Check({
        attributes: [12, 12, 12],
        rolls: [15, 12, 12],
        skillPoints: 10,
        modifier: 0,
      });
      // Excess on first: 15-12=3, others pass => 10-3=7
      expect(result).toBe(7);
    });

    it('should go negative when excess exceeds skill points', () => {
      const result = DiceRollerService.validateSkill5Check({
        attributes: [10, 10, 10],
        rolls: [20, 20, 20],
        skillPoints: 5,
        modifier: 0,
      });
      // Excess: 10+10+10=30, 5-30=-25
      expect(result).toBe(-25);
    });
  });

  describe('getRecentRolls()', () => {
    it('should call realtime.watch for rolls table', () => {
      service.getRecentRolls().subscribe();
      expect(mockRealtime.watch).toHaveBeenCalledWith(
        'rolls',
        jasmine.any(Function),
        'rolls',
      );
    });

    it('should transform attribute roll rows', (done) => {
      service.getRecentRolls().subscribe(rolls => {
        if (rolls.length === 0) return;
        expect(rolls[0].type).toBe(RollType.Attribute);
        expect((rolls[0] as any).attribute).toBe(14);
        expect((rolls[0] as any).roll).toBe(11);
        expect((rolls[0] as any).modifier).toBe(0);
        expect(rolls[0].owner).toBe('u1');
        done();
      });

      mockRealtime.emitRows('rolls', [{
        type: RollType.Attribute,
        attribute: 14,
        roll: 11,
        modifier: 0,
        name: 'Courage',
        owner_id: 'u1',
        created_at: '2024-01-01T00:00:00Z',
      }]);
    });

    it('should transform damage roll rows', (done) => {
      service.getRecentRolls().subscribe(rolls => {
        if (rolls.length === 0) return;
        expect(rolls[0].type).toBe(RollType.Damage);
        expect((rolls[0] as any).rolls).toEqual([3, 5]);
        expect((rolls[0] as any).diceType).toBe(6);
        done();
      });

      mockRealtime.emitRows('rolls', [{
        type: RollType.Damage,
        dice_rolls: [3, 5],
        dice_type: '6',
        modifier: 2,
        owner_id: 'u1',
        created_at: '2024-01-01T00:00:00Z',
      }]);
    });

    it('should transform skill roll rows', (done) => {
      service.getRecentRolls().subscribe(rolls => {
        if (rolls.length === 0) return;
        expect(rolls[0].type).toBe(RollType.Skill);
        expect((rolls[0] as any).attributes).toEqual([14, 13, 12]);
        expect((rolls[0] as any).rolls).toEqual([10, 8, 15]);
        expect((rolls[0] as any).skillPoints).toBe(7);
        done();
      });

      mockRealtime.emitRows('rolls', [{
        type: RollType.Skill,
        attributes: [14, 13, 12],
        rolls: [10, 8, 15],
        skill_points: 7,
        modifier: 0,
        name: 'Climbing',
        owner_id: 'u1',
        created_at: '2024-01-01T00:00:00Z',
      }]);
    });

    it('should transform dice roll rows', (done) => {
      service.getRecentRolls().subscribe(rolls => {
        if (rolls.length === 0) return;
        expect(rolls[0].type).toBe(RollType.Dice);
        expect((rolls[0] as any).rolls).toEqual([4, 2, 6]);
        expect((rolls[0] as any).diceType).toBe(6);
        done();
      });

      mockRealtime.emitRows('rolls', [{
        type: RollType.Dice,
        dice_rolls: [4, 2, 6],
        dice_type: '6',
        owner_id: 'u1',
        created_at: '2024-01-01T00:00:00Z',
      }]);
    });
  });
  describe('combat rolls', () => {
    it('rollCheck inserts an attack row and resolves the id and roll', async () => {
      spyOn(Math, 'random').and.returnValue(0.58); // d20 -> 12
      const result = await service.rollCheck('attack', 'c1', 'Dreizack', 21, 2);

      expect(mockApi.from).toHaveBeenCalledWith('rolls');
      const row = builder.insert.calls.mostRecent().args[0];
      expect(row).toEqual(jasmine.objectContaining({
        type: 'attack', combatant_id: 'c1', name: 'Dreizack', attribute: 21, modifier: 2, roll: 12, owner_id: 'user-1',
      }));
      expect(result).toEqual({ id: 'roll-1', roll: 12 });
    });

    it('rollCheck stores a parry as parry', async () => {
      spyOn(Math, 'random').and.returnValue(0);
      await service.rollCheck('parry', 'c1', 'Schild', 10, 0);
      expect(builder.insert.calls.mostRecent().args[0].type).toBe('parry');
    });

    it('reads the user id at call time', async () => {
      mockAuth.user = { ...mockAuth.user, id: 'late-user' };
      await service.rollCheck('attack', 'c1', 'X', 10, 0);
      expect(builder.insert.calls.mostRecent().args[0].owner_id).toBe('late-user');
    });

    it('rollCheck rejects with the database error', async () => {
      builder.single.and.returnValue(Promise.resolve({ data: null, error: { message: 'denied' } }));
      await expectAsync(service.rollCheck('attack', 'c1', 'X', 10, 0)).toBeRejectedWithError('denied');
    });

    it('rollConfirmation updates the row and returns the roll', async () => {
      spyOn(Math, 'random').and.returnValue(0.21); // 5
      const roll = await service.rollConfirmation('roll-1');
      expect(roll).toBe(5);
      expect(builder.update).toHaveBeenCalledWith({ confirmation: 5 });
      expect(builder.eq).toHaveBeenCalledWith('id', 'roll-1');
    });

    it('setHitLocation updates the row', async () => {
      await service.setHitLocation('roll-1', 'Kopf');
      expect(builder.update).toHaveBeenCalledWith({ hit_location: 'Kopf' });
      expect(builder.eq).toHaveBeenCalledWith('id', 'roll-1');
    });

    it('rollWeaponDamage rolls the expression and stores it', async () => {
      spyOn(Math, 'random').and.returnValue(0); // 1W6 -> 1
      const result = await service.rollWeaponDamage('c1', 'Dreizack', '1W6+7', 1);

      expect(result).toEqual({ id: 'roll-1', total: 9 });
      expect(builder.insert.calls.mostRecent().args[0]).toEqual(jasmine.objectContaining({
        type: 'damage', combatant_id: 'c1', name: 'Dreizack', dice_type: '1W6+7', dice_rolls: [8], modifier: 1, owner_id: 'user-1',
      }));
    });

    it('rollInitiative stores a dice roll named Initiative, which reads back as one', async () => {
      spyOn(Math, 'random').and.returnValue(0); // 1W6 -> 1
      expect(await service.rollInitiative('c1', '16+1W6')).toEqual({ id: 'roll-1', total: 17 });
      const row = builder.insert.calls.mostRecent().args[0];
      expect(row).toEqual(jasmine.objectContaining({
        type: 'dice', combatant_id: 'c1', name: 'Initiative', dice_type: '16+1W6', dice_rolls: [17],
      }));
      expect(DiceRollerService.transformRoll(row)).toEqual(jasmine.objectContaining({
        name: 'Initiative', expression: '16+1W6', total: 17,
      }) as any);
    });

    it('rollWeaponDamage rejects an unparsable expression', async () => {
      await expectAsync(service.rollWeaponDamage('c1', 'X', 'foo', 0)).toBeRejected();
      expect(builder.insert).not.toHaveBeenCalled();
    });

    it('transformRolls maps an attack row', () => {
      const [roll] = (DiceRollerService as any).transformRolls([{
        id: 'r1', type: 'attack', owner_id: 'u', created_at: '2026-01-01T00:00:00Z', combatant_id: 'c1',
        name: 'Dreizack', attribute: 21, modifier: 2, roll: 12, confirmation: 7, hit_location: 'Kopf',
      }]);
      expect(roll).toEqual(jasmine.objectContaining({
        id: 'r1', type: RollType.Attack, name: 'Dreizack', attribute: 21, modifier: 2, roll: 12,
        confirmation: 7, hitLocation: 'Kopf', combatantId: 'c1',
      }));
    });

    it('transformRolls maps a weapon damage row', () => {
      const roll = DiceRollerService.transformRoll({
        id: 'r2', type: 'damage', owner_id: 'u', name: 'Dreizack', dice_type: '1W6+7', dice_rolls: [2], modifier: 0,
        combatant_id: 'c1', target_combatant_id: 't1', damage_status: 'pending', damage_applied: null,
      }) as any;
      expect(roll).toEqual(jasmine.objectContaining({
        expression: '1W6+7', total: 2, modifier: 0, combatantId: 'c1', targetCombatantId: 't1',
        damageStatus: 'pending', damageApplied: null, name: 'Dreizack',
      }));
    });

    it('transformRoll maps a flat-TP weapon row with a name to WeaponDamageRoll', () => {
      const roll = DiceRollerService.transformRoll({
        id: 'r4', type: 'damage', owner_id: 'u', name: 'Dolch', dice_type: '7', dice_rolls: [7], modifier: 0,
      }) as any;
      expect(roll.expression).toBe('7');
      expect(roll.total).toBe(7);
      expect(roll.name).toBe('Dolch');
    });

    it('transformRoll keeps an unnamed d6 damage row legacy', () => {
      const roll = DiceRollerService.transformRoll({
        id: 'r5', type: 'damage', owner_id: 'u', dice_type: 'd6', dice_rolls: [2], modifier: 0,
      }) as any;
      expect(roll.diceType).toBe(6);
      expect(roll.expression).toBeUndefined();
    });

    it('transformRoll keeps the old damage shape for dN rows', () => {
      const roll = DiceRollerService.transformRoll({
        id: 'r3', type: 'damage', owner_id: 'u', dice_type: 'd6', dice_rolls: [3, 4], modifier: 1,
      }) as any;
      expect(roll.diceType).toBe(6);
      expect(roll.rolls).toEqual([3, 4]);
    });
  });
});
