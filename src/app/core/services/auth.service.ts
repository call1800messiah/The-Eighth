import { Injectable, inject } from '@angular/core';
import { Router } from '@angular/router';
import { BehaviorSubject, Observable, of } from 'rxjs';
import { catchError, distinctUntilChanged, map, startWith, switchMap } from 'rxjs/operators';
import type { User as SupabaseUser } from '@supabase/supabase-js';

import type { AuthUser } from '../../auth/models/auth-user';
import { ApiService } from './api.service';
import { UserService } from './user.service';



export type LoginResult = 'ok' | 'invalid' | 'failed';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private api = inject(ApiService);
  private router = inject(Router);
  private userService = inject(UserService);

  redirectUrl = '/';
  user$: BehaviorSubject<AuthUser>;
  user: AuthUser;

  constructor() {
    this.user$ = new BehaviorSubject<AuthUser>(null);

    this.api.getAuthState().pipe(
      distinctUntilChanged((a, b) => a?.id === b?.id && a?.email === b?.email),
      // The signed-in user is emitted at once, without roles (no isGM) until
      // the users table loads: components copy auth.user at creation and
      // need its id. A new sign-in starts again without roles, so the
      // previous user's GM role never carries over.
      switchMap(user => user ? this.userService.getUsers().pipe(
        startWith([]),
        catchError(error => {
          console.error(error);
          return of([]);
        }),
        map(users => AuthService.transformUser(user, users)),
      ) : of(null)),
    ).subscribe(user => {
      this.user = user;
      this.user$.next(this.user);
      if (user) {
        localStorage.setItem('user', JSON.stringify(user));
      } else {
        localStorage.setItem('user', null);
      }
    });
  }


  private static transformUser(supabaseUser: SupabaseUser | null, users: any[]): AuthUser | null {
    if (!supabaseUser) {
      return null;
    }

    const user = users.find(u => u.id === supabaseUser.id);

    return {
      id: supabaseUser.id,
      email: supabaseUser.email,
      ...user,
    };
  }


  isLoggedIn(): Observable<boolean> {
    return this.api.getAuthState().pipe(
      map(user => user !== null),
    );
  }


  /** Signs in and opens the page the visitor came for. */
  async login(email: string, password: string): Promise<LoginResult> {
    try {
      const { error } = await this.api.login(email, password);
      if (error) {
        console.error(error);
        return error.code === 'invalid_credentials' ? 'invalid' : 'failed';
      }
    } catch (error) {
      console.error(error);
      return 'failed';
    }
    this.router.navigate([this.redirectUrl]);
    this.redirectUrl = '/';
    return 'ok';
  }


  logout(): void {
    this.api.logout().then(() => {
      this.router.navigate(['auth']);
    });
  }
}
