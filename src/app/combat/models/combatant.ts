import type { Person } from '../../people';
import type { Attribute, CombatState } from '../../shared';

export interface Combatant {
  id: string;
  active: boolean;
  attributes: Attribute[];
  initiative: number;
  name?: string;
  person?: Person;
  states?: CombatState[];
}
