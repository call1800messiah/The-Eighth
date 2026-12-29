import type { CombatState } from '../shared/models/combat-state';
import type { Modifier } from '../shared/models/modifier';

/** One line on a combatant: a state with the modifiers it really has. */
export interface StateRow {
  name: string;
  link?: string;
  modifiers: Modifier[];
  /** A position (lying, kneeling), not an injury. */
  neutral: boolean;
  /** The stored states behind the line: every level of the same wound. */
  names: string[];
}

const POSITIONS = new Set(['Liegend', 'Knieend']);

/** "Armwunde Links 2" is the second wound there; null for any other state. */
function wound(name: string): { place: string; level: number } | null {
  const match = /^(\S*wunde\b.*?) (\d+)$/i.exec(name);
  return match && { place: match[1], level: Number(match[2]) };
}

/** Whether both are levels of the same wound, so only one of them applies. */
export function sameWound(a: string, b: string): boolean {
  const place = wound(a)?.place;
  return !!place && place === wound(b)?.place;
}

/**
 * The rules list a wound's modifiers per wound, so they count once per level.
 * Dice are rolled when the wound is taken; they are named, not multiplied.
 */
function atLevel({ target, value }: Modifier, level: number): Modifier {
  if (typeof value === 'number') return { target, value: value * level };
  return { target, value: level > 1 && /^-?\d+W\d+$/.test(value) ? `${value} je Wunde` : value };
}

/** A combatant's states; of several levels of one wound only the highest. */
export function stateRows(states: CombatState[] | null | undefined): StateRow[] {
  const all = states ?? [];
  return all
    .filter((state, index) => !all.some((other, i) => {
      if (!sameWound(state.name, other.name)) return false;
      const difference = wound(other.name).level - wound(state.name).level;
      return difference > 0 || (difference === 0 && i < index);
    }))
    .map(state => {
      const level = wound(state.name)?.level ?? 1;
      return {
        name: state.name,
        link: state.link,
        modifiers: (state.modifiers ?? []).map(modifier => atLevel(modifier, level)),
        neutral: POSITIONS.has(state.name),
        names: [...new Set([state, ...all.filter(other => sameWound(state.name, other.name))].map(s => s.name))],
      };
    });
}

/** The numeric modifiers of all lines added up per target, in order of appearance. */
export function modifierSum(rows: Pick<StateRow, 'modifiers'>[]): Modifier[] {
  const sums = new Map<string, number>();
  for (const { target, value } of rows.flatMap(row => row.modifiers)) {
    if (typeof value === 'number') sums.set(target, (sums.get(target) ?? 0) + value);
  }
  return [...sums].filter(([, value]) => value !== 0).map(([target, value]) => ({ target, value }));
}

/** "AT −3 · PA −3"; penalties get a minus sign, dice effects stay as written. */
export function modifierText(modifiers: Modifier[]): string {
  return modifiers.map(({ target, value }) => {
    const text = typeof value === 'number' && value > 0 ? `+${value}` : String(value);
    return `${target} ${text.replace(/(^|\s)-(?=\d)/g, '$1−')}`.trim();
  }).join(' · ');
}

/** The "Summe" line: only with two or more states that carry numbers. */
export function sumText(rows: StateRow[]): string {
  return rows.length > 1 ? modifierText(modifierSum(rows)) : '';
}
