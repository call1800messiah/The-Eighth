import type { Stats } from '@the-eighth/stat-blocks';
import type { Person } from '../../people';
import type { Attribute, CombatState } from '../../shared';

export interface Combatant {
  id: string;
  /** Can still fight; false shows as kampfunfähig, sorts last and gets no turn. */
  active: boolean;
  attributes: Attribute[];
  /** Done in the current round. */
  hasActed: boolean;
  initiative: number;
  name?: string;
  person?: Person;
  states?: CombatState[];
  /** The enemy this combatant was created from (#83); null for people and free-text combatants. */
  enemyId?: string | null;
  /** The enemy's stat block as copied when it joined the fight. */
  stats?: Stats | null;
}
