import type { Stats } from '@the-eighth/stat-blocks';

import {
  DEFAULT_COMBAT_ROLL_RULES,
  validCombatRollRules,
  type CombatRollRules,
  type CritRule,
} from '../core/services/combat-roll-rules';
import type { Combatant } from './models/combatant';

export { DEFAULT_COMBAT_ROLL_RULES, validCombatRollRules };
export type { CombatRollRules, CritRule };

export type CheckKind = 'attack' | 'parry';

export interface CheckResult {
  roll: number;
  /** The highest roll that still succeeds: value minus modifier. */
  target: number;
  success: boolean;
  special: 'critical' | 'fumble' | null;
  label: string | null;
}

/** Resolves a d20 attack or parry check; a critical always succeeds, a fumble always fails. */
export function checkResult(
  kind: CheckKind,
  roll: number,
  value: number,
  modifier: number,
  rules: CombatRollRules,
): CheckResult {
  const target = value - modifier;
  if (rules.critical.values.includes(roll)) {
    const label = kind === 'parry' ? rules.critical.parryLabel ?? rules.critical.label : rules.critical.label;
    return { roll, target, success: true, special: 'critical', label };
  }
  if (rules.fumble.values.includes(roll)) {
    return { roll, target, success: false, special: 'fumble', label: rules.fumble.label };
  }
  return { roll, target, success: roll <= target, special: null, label: null };
}

/** A critical is confirmed when the confirmation roll succeeds, a fumble when it fails. */
export function confirmResult(
  result: CheckResult,
  confirmation: number,
  rules: CombatRollRules,
): { confirmed: boolean; label: string } {
  const succeeded = confirmation <= result.target;
  const confirmed = result.special === 'fumble' ? !succeeded : succeeded;
  const label = result.label ?? (result.special === 'fumble' ? rules.fumble.label : rules.critical.label);
  return { confirmed, label: `${label} ${confirmed ? 'bestätigt' : 'nicht bestätigt'}` };
}

/** stats.attacks, else the person's combatStats.attacks, else none. */
export function attacksOf(combatant: Combatant): Stats[] {
  const own = combatant.stats?.['attacks'];
  if (Array.isArray(own)) return own as Stats[];
  const person = combatant.person?.combatStats?.['attacks'];
  return Array.isArray(person) ? person as Stats[] : [];
}

/** Armor (RS): combatant stats, then the person's rs attribute, then the person's combat stats, else 0. */
export function armorOf(combatant: Combatant): number {
  const isNumber = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);
  const fromStats = combatant.stats?.['rs'];
  if (isNumber(fromStats)) return fromStats;
  const attribute = combatant.person?.attributes?.find(a => a.type === 'rs')?.current;
  if (isNumber(attribute)) return attribute;
  const fromPerson = combatant.person?.combatStats?.['rs'];
  return isNumber(fromPerson) ? fromPerson : 0;
}

export function proposedDamage(tp: number, rs: number): number {
  return Math.max(0, tp - rs);
}
