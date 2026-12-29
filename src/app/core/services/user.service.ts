import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import type { User } from '../models/user';
import { isTextSize } from '../text-size';
import { RealtimeService } from './supabase-realtime.service';

interface UserRow {
  id: string;
  name: string;
  text_size?: number;
  view_stats?: boolean;
  view_location: boolean;
  view_ancestry: boolean;
  view_banner: boolean;
  view_name: boolean;
  view_title: boolean;
  user_roles: { role: string }[];
}

@Injectable({
  providedIn: 'root'
})
export class UserService {
  private realtime = inject(RealtimeService);

  private users$: Observable<User[]>;


  private static transformUsers(rows: UserRow[]): User[] {
    return rows.map(row => ({
      id: row.id,
      name: row.name,
      isGM: row.user_roles?.some(r => r.role === 'gm') ?? false,
      isAssistant: row.user_roles?.some(r => r.role === 'assistant') ?? false,
      ...(isTextSize(row.text_size) && { textSize: row.text_size }),
      viewStats: !!row.view_stats,
      viewLocation: !!row.view_location,
      viewAncestry: !!row.view_ancestry,
      viewBanner: row.view_banner,
      viewName: row.view_name,
      viewTitle: row.view_title,
    }));
  }


  getUsers(): Observable<User[]> {
    if (!this.users$) {
      this.users$ = this.realtime.watch<UserRow>(
        'users',
        query => query.select('*, user_roles(role)'),
        'users',
        ['user_roles'],
      ).pipe(
        map(UserService.transformUsers),
      );
    }

    return this.users$;
  }
}
