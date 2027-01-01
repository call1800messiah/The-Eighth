import type { AuthUser } from '../auth/models/auth-user';
import type { User } from '../core/models/user';
import { isDead, type Person } from '../people/models/person';

export interface OverviewCharacter {
  person: Person;
  /** GM: whose character it is; null on one's own. */
  player: string | null;
}

/**
 * The characters on the Übersicht, by name: a player's own living ones; for a
 * GM also those of every other user, with the owner's name.
 */
export function overviewCharacters(people: Person[], users: User[], viewer: AuthUser | null): OverviewCharacter[] {
  const living = people
    .filter(person => person.pc && person.owner && !isDead(person) && person.status !== 'draft')
    .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  if (!viewer?.isGM) {
    return living.filter(person => person.owner === viewer?.id).map(person => ({ person, player: null }));
  }
  const others = new Map(users.filter(user => !user.isAssistant && user.id !== viewer.id).map(user => [user.id, user.name]));
  return living
    .filter(person => person.owner === viewer.id || others.has(person.owner))
    .map(person => ({ person, player: person.owner === viewer.id ? null : others.get(person.owner)! }));
}
