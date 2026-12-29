import type { Stats } from '@the-eighth/stat-blocks';

import type { User } from '../core/models/user';
import { visibleName } from '../people/person-access';
import type { CombatState } from '../shared/models/combat-state';
import { HEALTH_LABELS, healthState, type HealthState } from './health';
import type { Combatant } from './models/combatant';

/** What a viewer sees of a combatant: one set of rules for cards, order, map and panel. */

/** A person's name as the viewer may see it, else the combatant's own. */
export function combatantName(user: User | null, combatant: Combatant): string {
  return combatant.person ? visibleName(user, combatant.person) : combatant.name ?? 'Unbekannt';
}

/** The viewer's own character ("Du"). */
export function isOwn(user: User | null, combatant: Combatant): boolean {
  return !!user && !!combatant.person && combatant.person.owner === user.id;
}

/** Rolls for the combatant, changes its energies, initiative and states: the GM and its owner. */
export function canPlay(user: User | null, combatant: Combatant): boolean {
  return !!user?.isGM || isOwn(user, combatant);
}

/** No player character: enemies, NPCs and free combatants. */
export function isFoe(combatant: Combatant): boolean {
  return !combatant.person?.pc;
}

/**
 * Whether the viewer sees the energies as numbers. Everyone sees a player
 * character's; of the others, players see only a rough state.
 */
export function seesEnergies(user: User | null, combatant: Combatant): boolean {
  return !!combatant.person?.pc || canPlay(user, combatant);
}

export function kindLabel(user: User | null, combatant: Combatant): string {
  if (isOwn(user, combatant)) return 'Du';
  if (combatant.person) return combatant.person.pc ? 'Spielercharakter' : 'NSC';
  return combatant.enemyId ? 'Gegner' : 'Frei';
}

export function portraitOf(combatant: Combatant): string | null {
  return combatant.person?.image ? combatant.person.imageThumb ?? null : null;
}

/** The rough state shown instead of energies; whoever is out of the fight is always "kampfunfähig". */
export function healthOf(combatant: Combatant, thresholds: number[]): { state: HealthState; label: string } | null {
  const lep = combatant.attributes?.find(attribute => attribute.type === 'lep');
  const state = combatant.active ? healthState(lep?.current, lep?.max, thresholds) : 'down';
  return state ? { state, label: HEALTH_LABELS[state] } : null;
}

/** The stat block: an enemy's copy, or a person's combat stats (GM and owner). */
export function statsOf(user: User | null, combatant: Combatant): Stats | null {
  if (!canPlay(user, combatant)) return null;
  return combatant.stats ?? combatant.person?.combatStats ?? null;
}

/** "AT −3 · PA −3"; penalties get a minus sign, dice effects stay as written. */
export function modifierText(state: CombatState): string {
  return (state.modifiers ?? []).map(({ target, value }) => {
    const text = typeof value === 'number' && value > 0 ? `+${value}` : String(value);
    return `${target} ${text.replace(/^-/, '−')}`.trim();
  }).join(' · ');
}

/** How many turns until the viewer's next character acts; null when none will this round. */
export function nextOwnTurn(
  user: User | null, combatants: Combatant[], activeId: string | null,
): { name: string; turns: number } | null {
  const waiting = combatants.filter(c => c.active && !c.hasActed && c.id !== activeId);
  const index = waiting.findIndex(c => isOwn(user, c));
  return index < 0 ? null : { name: combatantName(user, waiting[index]), turns: index + 1 };
}

const NUMBERS = ['null', 'einem', 'zwei', 'drei', 'vier', 'fünf', 'sechs', 'sieben', 'acht', 'neun', 'zehn', 'elf', 'zwölf'];

/** "Tau ist als Nächstes dran", "Tau ist in drei Zügen dran". */
export function turnHint(next: { name: string; turns: number } | null): string {
  if (!next) return '';
  return next.turns === 1
    ? `${next.name} ist als Nächstes dran`
    : `${next.name} ist in ${NUMBERS[next.turns] ?? next.turns} Zügen dran`;
}
