import { Injectable, inject } from '@angular/core';
import { Observable, combineLatest, from, merge, of } from 'rxjs';
import { filter, map, pairwise, retry, skip, startWith, switchMap } from 'rxjs/operators';

import { ApiService } from '../../core/services/api.service';
import { PopoverService } from '../../core/services/popover.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { UserService } from '../../core/services/user.service';
import { EditAccessComponent } from '../components/edit-access/edit-access.component';
import { getEntityType } from '../utils/entity-type';
import type { AccessControlledItem } from '../../core/models/access-controlled-item';
import type { User } from '../../core/models/user';

export interface AccessState {
  /** none: creator and GM only; some: some players; all: every player. */
  state: 'none' | 'some' | 'all';
  /** Everyone who sees it (GMs and the owner included), sorted. */
  names: string[];
  /** The players it was shared with explicitly, sorted. */
  sharedWith: string[];
  /** The creator's name (empty when unknown). */
  ownerName: string;
}

/** How many of several items one player sees. */
export interface MemberAccess {
  user: User;
  seen: number;
  total: number;
}

/** Ids per read: more would make the request's URL too long. */
const READ_SIZE = 100;
/** The database returns at most this many rows at once (PGRST_DB_MAX_ROWS). */
const MAX_ROWS = 1000;

interface AccessRows {
  rows: { entity_id: string; user_id: string }[];
  error: unknown;
}

const NO_ACCESS: AccessState = { state: 'none', names: [], sharedWith: [], ownerName: '' };

/**
 * Who can see one item, for the access indicators (old and new). Owners and
 * GMs see it through RLS; players through `document_access` rows.
 */
@Injectable({ providedIn: 'root' })
export class AccessStateService {
  private api = inject(ApiService);
  private popover = inject(PopoverService);
  private realtime = inject(RealtimeService);
  private userService = inject(UserService);
  /** Per entity type, the read that is about to start and still takes ids. */
  private readonly nextRead = new Map<string, { ids: Set<string>; result: Promise<AccessRows> }>();

  watch(item: AccessControlledItem): Observable<AccessState> {
    return combineLatest([this.users(), this.changes()]).pipe(
      switchMap(([users]) => from(this.read(item, users))),
    );
  }

  /**
   * For several items (the gallery's selection): for every player how many
   * of them they see, through a row or as their owner. GMs see everything and
   * agents are never shared with, so neither is listed.
   */
  /** Per player, how many of the items they see; null when the access cannot be read. */
  watchMany(entityType: string, ids: string[], owners: Record<string, string>): Observable<MemberAccess[] | null> {
    return combineLatest([this.users(), this.changes()]).pipe(
      switchMap(([users]) => from(this.readMany(entityType, ids, owners, users))),
    );
  }

  /** Grants and revokes on every item in one transaction (migration 038); false when refused. */
  async changeMany(entityType: string, ids: string[], grant: string[], revoke: string[]): Promise<boolean> {
    const { data, error } = await this.api.rpc('change_entities_access' as any, {
      p_entity_type: entityType,
      p_entity_ids: ids,
      p_grant: grant,
      p_revoke: revoke,
    } as any) as { data: string[] | null; error: any };
    if (error) {
      console.error('Changing access failed', error);
      return false;
    }
    // Other clients (also users who lost access) re-fetch.
    for (const type of data ?? []) {
      this.realtime.broadcastAccessChange(type);
    }
    return true;
  }

  private users(): Observable<User[]> {
    // Agents are never shared with: an item shared with every player counts as shared with all.
    return this.userService.getUsers().pipe(
      map(users => users.filter(user => !user.isAssistant)),
      filter(users => users.length > 0),
      retry({ delay: 5000 }),
    );
  }

  /** Emits at once, then whenever access may have changed. */
  private changes(): Observable<unknown> {
    // One shared watch for every indicator: a channel per list row overruns
    // the realtime server's channel limit per connection, and then access
    // broadcasts and other changes stop arriving. It only signals a change,
    // so it reads one row. A failed fetch would end it for every indicator at
    // once, so it subscribes again.
    const accessChanged$ = this.realtime.watch<any>(
      'document_access',
      query => query.select('entity_id').limit(1),
      'access-indicators',
    ).pipe(
      retry({ delay: 5000 }),
      // Its first emission is the read it starts with (or the cached one); the
      // indicator reads on its own at once (startWith below), so skip it.
      skip(1),
    );
    // The access form just closed: it may have changed this item.
    const formClosed$ = this.popover.isPopoverVisible$.pipe(
      pairwise(),
      filter(([before, now]) => before && !now),
    );
    return merge(accessChanged$, formClosed$).pipe(startWith(null));
  }

  private async readMany(entityType: string, ids: string[], owners: Record<string, string>, users: User[]): Promise<MemberAccess[] | null> {
    const chunks = Array.from({ length: Math.ceil(ids.length / READ_SIZE) },
      (_, i) => ids.slice(i * READ_SIZE, (i + 1) * READ_SIZE));
    const results = await Promise.all(chunks.map(chunk => this.fetchRows(entityType, chunk)));
    const error = results.find(result => result.error)?.error;
    if (error) {
      // Unknown, not "nobody": counting it as no access would invite needless grants.
      console.error('Reading access failed', error);
      return null;
    }
    const rows = new Set(results.flatMap(result => result.rows)
      .map(row => `${row.entity_id}|${row.user_id}`));
    return users
      .filter(user => !user.isGM)
      .map(user => ({
        user,
        seen: ids.filter(id => owners[id] === user.id || rows.has(`${id}|${user.id}`)).length,
        total: ids.length,
      }))
      .sort((a, b) => a.user.name.localeCompare(b.user.name, 'de'));
  }

  edit(item: AccessControlledItem): void {
    this.popover.showPopover('Zugriff regeln', EditAccessComponent, {
      collection: item.collection,
      documentId: item.id,
      ownerId: item.owner,
    });
  }

  /** All rows of up to READ_SIZE items, however many users they are shared with. */
  private async fetchRows(entityType: string, ids: string[]): Promise<AccessRows> {
    const rows: AccessRows['rows'] = [];
    while (true) {
      const { data, error } = await this.api.from('document_access' as any)
        .select('entity_id, user_id')
        .eq('entity_type', entityType)
        .in('entity_id', ids)
        .order('entity_id')
        .order('user_id')
        .range(rows.length, rows.length + MAX_ROWS - 1) as { data: any; error: any };
      if (error) {
        return { rows: [], error };
      }
      rows.push(...(data ?? []));
      if ((data ?? []).length < MAX_ROWS) {
        return { rows, error: null };
      }
    }
  }

  /**
   * The rows of one item, read together with every other item asked for at
   * the same moment: a list has an indicator per row, and after a change all
   * of them read again.
   */
  private readRows(entityType: string, id: string): Promise<AccessRows> {
    let next = this.nextRead.get(entityType);
    if (!next || next.ids.size >= READ_SIZE) {
      const ids = new Set<string>();
      const started = { ids, result: Promise.resolve().then(async (): Promise<AccessRows> => {
        if (this.nextRead.get(entityType) === started) {
          this.nextRead.delete(entityType);
        }
        return this.fetchRows(entityType, [...ids]);
      }) };
      this.nextRead.set(entityType, next = started);
    }
    next.ids.add(id);
    return next.result;
  }

  private async read(item: AccessControlledItem, users: User[]): Promise<AccessState> {
    const { rows, error } = await this.readRows(getEntityType(item.collection), item.id);
    if (error) {
      return NO_ACCESS;
    }

    const explicit = rows.filter(row => row.entity_id === item.id).map(row => row.user_id);
    const players = users.filter(user => !user.isGM && user.id !== item.owner);
    const nameOf = (id: string) => users.find(user => user.id === id)?.name ?? '';

    const seeing = new Set(explicit);
    users.filter(user => user.isGM || user.id === item.owner).forEach(user => seeing.add(user.id));
    const names = [...seeing].map(nameOf).filter(Boolean).sort();
    const sharedWith = players.filter(user => explicit.includes(user.id)).map(user => user.name).sort();

    const state = players.length > 0 && players.every(user => explicit.includes(user.id))
      ? 'all'
      : sharedWith.length > 0 ? 'some' : 'none';
    return { state, names, sharedWith, ownerName: nameOf(item.owner) };
  }
}
