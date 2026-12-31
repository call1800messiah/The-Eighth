import type { AuthUser } from '../auth/models/auth-user';
import type { User } from '../core/models/user';
import { isDead, type Person } from '../people/models/person';

export interface OverviewCharacter {
  person: Person;
  /** GM: whose character it is; null on one's own. */
  player: string | null;
}

/**
 * The characters on the Übersicht: a player's own living ones; for a GM those
 * of every player, not the GMs' own.
 */
export function overviewCharacters(people: Person[], users: User[], viewer: AuthUser | null): OverviewCharacter[] {
  const living = people.filter(person => person.pc && person.owner && !isDead(person) && person.status !== 'draft');
  if (!viewer?.isGM) {
    return living.filter(person => person.owner === viewer?.id).map(person => ({ person, player: null }));
  }
  const players = new Map(users.filter(user => !user.isGM && !user.isAssistant).map(user => [user.id, user.name]));
  return living.filter(person => players.has(person.owner)).map(person => ({ person, player: players.get(person.owner)! }));
}
