import type { User } from '../core/models/user';
import type { Person } from './models/person';

export function canSee(user: User | null, person: Person, flag?: keyof Pick<User,
  'viewName' | 'viewTitle' | 'viewStats' | 'viewLocation' | 'viewAncestry' | 'viewBanner'>): boolean {
  return !!user && !!(user.isGM || user.id === person.owner || (flag && user[flag]));
}

export function visibleName(user: User | null, person: Person): string {
  return canSee(user, person, 'viewName') ? person.name : person.name.split(' ')[0];
}
