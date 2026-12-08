/** Which d20 results are a crit or a fumble, and how they are named (#84). */
export interface CritRule {
  values: number[];
  label: string;
  /** The name of a critical on a parry; `label` when unset. */
  parryLabel?: string;
  /** Whether the result needs a confirmation roll. */
  confirm: boolean;
}

export interface CombatRollRules {
  critical: CritRule;
  fumble: CritRule;
}

/** Equals the default of rules_config.combat_roll_rules (migration 031). */
export const DEFAULT_COMBAT_ROLL_RULES: CombatRollRules = {
  critical: { values: [1], label: 'Glücklicher Angriff', parryLabel: 'Glückliche Parade', confirm: true },
  fumble: { values: [20], label: 'Patzer', confirm: true },
};

function validRule(value: unknown): CritRule | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const rule = value as Record<string, unknown>;
  if (
    !Array.isArray(rule['values']) || rule['values'].length === 0
    || !rule['values'].every(n => Number.isInteger(n) && n >= 1 && n <= 20)
    || typeof rule['label'] !== 'string'
    || typeof rule['confirm'] !== 'boolean'
    || (rule['parryLabel'] !== undefined && typeof rule['parryLabel'] !== 'string')
  ) {
    return null;
  }
  const result: CritRule = { values: [...rule['values'] as number[]], label: rule['label'], confirm: rule['confirm'] };
  if (rule['parryLabel'] !== undefined) result.parryLabel = rule['parryLabel'] as string;
  return result;
}

/** Mirrors the CHECK on rules_config.combat_roll_rules; anything else gives a copy of the default. */
export function validCombatRollRules(value: unknown): CombatRollRules {
  const rules = value && typeof value === 'object' ? value as Record<string, unknown> : {};
  const critical = validRule(rules['critical']);
  const fumble = validRule(rules['fumble']);
  if (critical && fumble) return { critical, fumble };
  return {
    critical: { ...DEFAULT_COMBAT_ROLL_RULES.critical, values: [...DEFAULT_COMBAT_ROLL_RULES.critical.values] },
    fumble: { ...DEFAULT_COMBAT_ROLL_RULES.fumble, values: [...DEFAULT_COMBAT_ROLL_RULES.fumble.values] },
  };
}
