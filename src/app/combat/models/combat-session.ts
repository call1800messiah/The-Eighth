/** The running fight. */
export interface CombatSession {
  id: string;
  /** The combat round (KR), from 1. */
  round: number;
  /** Whose turn it is; null before the first turn or when that combatant was removed. */
  activeCombatantId: string | null;
  /** Where the fight takes place, if it is set and the viewer may see it. */
  placeName: string | null;
}
