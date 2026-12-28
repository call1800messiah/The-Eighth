import type { User } from '../core/models/user';
import type { Relative } from './models/relative';

export function canSee(user: User | null, person: Pick<Relative, 'owner'>, flag?: keyof Pick<User,
  'viewName' | 'viewTitle' | 'viewStats' | 'viewLocation' | 'viewAncestry' | 'viewBanner'>): boolean {
  return !!user && !!(user.isGM || (person.owner && user.id === person.owner) || (flag && user[flag]));
}

export function visibleName(user: User | null, person: Pick<Relative, 'name' | 'owner'>): string {
  return canSee(user, person, 'viewName') ? person.name : person.name.split(' ')[0];
}
