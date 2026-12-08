import type { User } from '../../core/models/user';

export interface AuthUser extends User {
  id: string;
  email: string;
}

export function gmUserId(user: AuthUser | null): string | null {
  return user?.isGM ? user.id : null;
}
