import {
  DEFAULT_COMBAT_ROLL_RULES,
  armorOf,
  attacksOf,
  checkResult,
  confirmResult,
  proposedDamage,
  validCombatRollRules,
} from './attack-rolls';
import type { Combatant } from './models/combatant';

describe('attack-rolls', () => {
  const D = DEFAULT_COMBAT_ROLL_RULES;
  const combatant = (extra: Omit<Partial<Combatant>, 'person'> & { person?: any } = {}): Combatant =>
    ({ id: 'c', active: false, attributes: [], initiative: 0, ...extra } as Combatant);

  describe('checkResult()', () => {
    it('succeeds on a roll at or under the value', () => {
      expect(checkResult('attack', 12, 21, 0, D))
        .toEqual({ roll: 12, target: 21, success: true, special: null, label: null });
    });

    it('fails a fumble even when the value is high', () => {
      const result = checkResult('attack', 20, 21, 0, D);
      expect(result.success).toBeFalse();
      expect(result.special).toBe('fumble');
      expect(result.label).toBe('Patzer');
    });

    it('succeeds a critical even when the target is below the roll', () => {
      const result = checkResult('attack', 1, 3, 5, D);
      expect(result.target).toBe(-2);
      expect(result.success).toBeTrue();
      expect(result.special).toBe('critical');
      expect(result.label).toBe('Glücklicher Angriff');
    });

    it('fails a plain roll above the target', () => {
      const result = checkResult('attack', 2, 3, 5, D);
      expect(result.success).toBeFalse();
      expect(result.special).toBeNull();
    });

    it('uses the parry label for a critical parry', () => {
      expect(checkResult('parry', 1, 16, 0, D).label).toBe('Glückliche Parade');
    });

    it('falls back to the label without a parry label', () => {
      const rules = { ...D, critical: { ...D.critical, parryLabel: undefined } };
      expect(checkResult('parry', 1, 16, 0, rules).label).toBe('Glücklicher Angriff');
    });
  });

  describe('confirmResult()', () => {
    it('confirms a critical when the confirmation succeeds', () => {
      const result = checkResult('attack', 1, 10, 0, D);
      expect(confirmResult(result, 10, D)).toEqual({ confirmed: true, label: 'Glücklicher Angriff bestätigt' });
      expect(confirmResult(result, 11, D)).toEqual({ confirmed: false, label: 'Glücklicher Angriff nicht bestätigt' });
    });

    it('confirms a fumble when the confirmation fails', () => {
      const result = checkResult('attack', 20, 10, 0, D);
      expect(confirmResult(result, 5, D)).toEqual({ confirmed: false, label: 'Patzer nicht bestätigt' });
      expect(confirmResult(result, 15, D)).toEqual({ confirmed: true, label: 'Patzer bestätigt' });
    });
  });

  describe('validCombatRollRules()', () => {
    it('falls back on null and an incomplete value', () => {
      expect(validCombatRollRules(null)).toEqual(D);
      expect(validCombatRollRules({ critical: { values: [] } })).toEqual(D);
    });

    it('keeps valid rules', () => {
      const rules = {
        critical: { values: [1, 2], label: 'Krit', confirm: false },
        fumble: { values: [19, 20], label: 'Patzer', confirm: true },
      };
      expect(validCombatRollRules(rules)).toEqual(rules);
    });

    it('falls back on out-of-range or mistyped values', () => {
      const bad = (critical: any) => validCombatRollRules({ critical, fumble: D.fumble });
      expect(bad({ ...D.critical, values: [0] })).toEqual(D);
      expect(bad({ ...D.critical, values: [21] })).toEqual(D);
      expect(bad({ ...D.critical, values: [1.5] })).toEqual(D);
      expect(bad({ ...D.critical, confirm: 'yes' })).toEqual(D);
      expect(bad({ ...D.critical, label: 3 })).toEqual(D);
      expect(bad({ ...D.critical, parryLabel: 3 })).toEqual(D);
    });

    it('returns a copy of the default', () => {
      expect(validCombatRollRules(undefined)).not.toBe(D);
    });
  });

  describe('attacksOf()', () => {
    it('is empty without attacks', () => {
      expect(attacksOf(combatant({ stats: {} }))).toEqual([]);
    });

    it('reads the combatant stats first', () => {
      expect(attacksOf(combatant({ stats: { attacks: [{ name: 'a' }] } }))).toEqual([{ name: 'a' }]);
    });

    it('falls back on the person combat stats', () => {
      const person = { combatStats: { attacks: [{ name: 'p' }] } };
      expect(attacksOf(combatant({ stats: null, person }))).toEqual([{ name: 'p' }]);
    });

    it('ignores non-array values', () => {
      expect(attacksOf(combatant({ stats: { attacks: 'x' } }))).toEqual([]);
    });
  });

  describe('armorOf()', () => {
    it('prefers the combatant stats', () => {
      const person = { attributes: [{ type: 'rs', current: 2 }], combatStats: { rs: 1 } };
      expect(armorOf(combatant({ stats: { rs: 3 }, person }))).toBe(3);
    });

    it('then the person rs attribute', () => {
      const person = { attributes: [{ type: 'rs', current: 2 }], combatStats: { rs: 1 } };
      expect(armorOf(combatant({ stats: {}, person }))).toBe(2);
    });

    it('then the person combat stats', () => {
      expect(armorOf(combatant({ person: { attributes: [], combatStats: { rs: 1 } } }))).toBe(1);
    });

    it('is 0 without any', () => {
      expect(armorOf(combatant())).toBe(0);
      expect(armorOf(combatant({ stats: { rs: 'x' } }))).toBe(0);
    });
  });

  describe('proposedDamage()', () => {
    it('subtracts armor, not below 0', () => {
      expect(proposedDamage(12, 3)).toBe(9);
      expect(proposedDamage(2, 3)).toBe(0);
    });
  });
});
