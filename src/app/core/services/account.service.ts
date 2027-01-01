import { Injectable, inject } from '@angular/core';

import { ApiService } from './api.service';
import { AuthService } from './auth.service';

/** same: the new password is the old one; weak: the server's rules refuse it. */
export type PasswordResult = 'ok' | 'wrong' | 'same' | 'weak' | 'failed';

/** What a user changes about their own account (Einstellungen › Konto). */
@Injectable({ providedIn: 'root' })
export class AccountService {
  private readonly api = inject(ApiService);
  private readonly auth = inject(AuthService);

  /** The display name; false when it was not saved. */
  async rename(name: string): Promise<boolean> {
    const user = this.auth.user;
    if (!user) return false;
    // RLS turns a forbidden update into one that changes no row; asking for it back tells.
    const { data, error } = await this.api.from('users').update({ name }).eq('id', user.id).select('id');
    if (error) console.error(error);
    return !error && !!data?.length;
  }

  /**
   * The server does not ask for the current password, so an open session
   * would be enough to take over the account: signing in with it checks it.
   */
  async changePassword(current: string, next: string): Promise<PasswordResult> {
    const email = this.auth.user?.email;
    if (!email) return 'failed';
    try {
      const { error: signIn } = await this.api.login(email, current);
      if (signIn) return signIn.code === 'invalid_credentials' ? 'wrong' : 'failed';
      const { error } = await this.api.updatePassword(next);
      if (!error) return 'ok';
      if (error.code === 'same_password') return 'same';
      if (error.code === 'weak_password') return 'weak';
      console.error(error);
    } catch (error) {
      console.error(error);
    }
    return 'failed';
  }
}
