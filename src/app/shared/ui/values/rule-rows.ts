import type { Attribute } from '../../models/attribute';
import type { RuleRowView } from '../rule-row/rule-row.component';

/** A talent, spell or liturgy of a person, as far as a row needs it. */
export interface ValuedRule {
  id: string;
  name: string;
  value?: number;
  attributeOne?: string;
  attributeTwo?: string;
  attributeThree?: string;
  encumbrance?: string;
  category?: string;
}

/** An advantage, disadvantage, feat or cantrip. */
export interface PlainRule {
  id: string;
  name: string;
  level?: string;
  details?: string;
  category?: string;
}

export const NO_CATEGORY = 'Ohne Kategorie';

const codes = (rule: Pick<ValuedRule, 'attributeOne' | 'attributeTwo' | 'attributeThree'>): string[] | null =>
  rule.attributeOne && rule.attributeTwo && rule.attributeThree
    ? [rule.attributeOne, rule.attributeTwo, rule.attributeThree]
    : null;

export function attributeCheck(rule: Pick<ValuedRule, 'attributeOne' | 'attributeTwo' | 'attributeThree'>): string {
  return codes(rule)?.map(code => code.toUpperCase()).join('|') ?? '';
}

/** Skills keep a value column even without a check or encumbrance. */
export function toRuleRow(rule: ValuedRule, unchecked: 'inline' | 'column' = 'inline'): RuleRowView {
  const check = attributeCheck(rule);
  if (check) {
    return { id: rule.id, name: rule.name, kind: 'check', check, value: rule.value ?? 0 };
  }
  if (rule.encumbrance) {
    return { id: rule.id, name: rule.name, kind: 'technique', check: rule.encumbrance, value: rule.value ?? 0 };
  }
  if (unchecked === 'column') {
    return { id: rule.id, name: rule.name, kind: 'value', value: rule.value ?? 0 };
  }
  return { id: rule.id, name: rule.name, kind: 'plain', ...(rule.value != null ? { level: String(rule.value) } : {}) };
}

export function toPlainRow(rule: PlainRule): RuleRowView {
  return {
    id: rule.id,
    name: rule.name,
    kind: 'plain',
    ...(rule.level ? { level: String(rule.level) } : {}),
    ...(rule.details ? { details: rule.details } : {}),
  };
}

/** The person's current values of the three check attributes; null when one is missing. */
export function checkValues(
  rule: Pick<ValuedRule, 'attributeOne' | 'attributeTwo' | 'attributeThree'>,
  attributes: Attribute[],
): [number, number, number] | null {
  const check = codes(rule);
  if (!check) {
    return null;
  }
  const values = check.map(code => attributes.find(a => a.type.toLowerCase() === code.toLowerCase())?.current);
  return values.every(v => typeof v === 'number') ? values as [number, number, number] : null;
}

/** Groups in German order, "Ohne Kategorie" last; items keep their order. */
export function groupByCategory<T extends { category?: string }>(items: T[]): { category: string; items: T[] }[] {
  const groups = new Map<string, T[]>();
  for (const item of items) {
    const category = item.category?.trim() || NO_CATEGORY;
    groups.set(category, [...(groups.get(category) ?? []), item]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a === NO_CATEGORY ? 1 : b === NO_CATEGORY ? -1 : a.localeCompare(b, 'de'))
    .map(([category, grouped]) => ({ category, items: grouped }));
}

const fold = (text: string): string => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

/** Case- and accent-insensitive; an empty filter matches everything. */
export function matchesFilter(name: string, filter: string): boolean {
  const wanted = fold(filter.trim());
  return !wanted || fold(name).includes(wanted);
}
