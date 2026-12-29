import { Injectable, OnDestroy, inject } from '@angular/core';
import { Observable, shareReplay, Subject } from 'rxjs';
import { filter } from 'rxjs/operators';
import { SupabaseClient, RealtimeChannel } from '@supabase/supabase-js';

import { SUPABASE_CLIENT } from '../providers/supabase.provider';
import type { Database } from '../../../types/supabase';

type TableName = keyof Database['public']['Tables'];

/**
 * Maps entity table names to the entity_type string used in document_access.
 * Only tables whose RLS SELECT policy checks document_access are listed here.
 * Watches for unlisted tables (rules, timelines, etc.) are unaffected by
 * access changes and will not re-fetch when document_access changes.
 */
const ACCESS_CONTROLLED_TABLES: Partial<Record<TableName | 'entity_display_images' | 'revealed_enemies', string>> = {
  people:          'person',
  places:          'place',
  quests:          'quest',
  projects:        'project',
  achievements:    'achievement',
  inventory:       'inventory',
  notes:           'note',
  rolls:           'roll',
  flows:           'flow',
  historic_events: 'historic_event',
  info_boxes:      'info_box',
  images:          'image',
  // A view, not in TableName. Its rows also depend on who sees the entity;
  // DisplayImageService passes that entity type as an extra access type.
  entity_display_images: 'image',
  // A view: the enemy types shared with a player (migration 044).
  revealed_enemies: 'enemy',
};

/**
 * A table whose changes re-run a watch. `when` decides per change; a change
 * it cannot judge (a DELETE carries only the key under RLS) should pass.
 */
export interface TriggerTable {
  table: TableName;
  when?: (payload: { eventType: string; new: any; old: any }) => boolean;
}

/** Views watched like tables; they have no change events of their own. */
const VIEWS = new Set<string>(['entity_display_images', 'revealed_enemies']);

@Injectable({
  providedIn: 'root'
})
export class RealtimeService implements OnDestroy {
  private supabase = inject<SupabaseClient<Database>>(SUPABASE_CLIENT);

  private channels: RealtimeChannel[] = [];
  private cache = new Map<string, Observable<any>>();
  /** Makes every channel name unique; see channelName(). */
  private channelSeq = 0;

  /**
   * Emits the entity_type whenever document_access changes.
   * Fed by both postgres_changes (for grants) and broadcast (for revocations).
   */
  private documentAccessChanges$ = new Subject<string>();
  private documentAccessChannelReady = false;


  /**
   * Watch a table for changes. Returns a shared Observable that emits the full
   * result set on initial load and after every INSERT/UPDATE/DELETE.
   *
   * For access-controlled tables, also re-fetches when document_access changes
   * for the current user — so granted or revoked access takes effect immediately
   * without a page reload.
   *
   * @param table    The table name to watch.
   * @param queryFn  Optional function to customise the select query.
   * @param cacheKey Optional key. Identical keys share a single subscription.
   * @param triggerTables Tables whose changes also re-run the query.
   * @param accessTypes Further document_access entity types that re-run it
   *                    (besides the table's own, from ACCESS_CONTROLLED_TABLES).
   */
  watch<T>(
    table: TableName,
    // Untyped: queryFn receives from(table).select(), and ReturnType of the
    // overloaded from() picks its views overload, which no table query fits.
    queryFn?: (query: any) => any,
    cacheKey?: string,
    triggerTables?: (TableName | TriggerTable)[],
    accessTypes?: string[],
  ): Observable<T[]> {
    if (cacheKey && this.cache.has(cacheKey)) {
      return this.cache.get(cacheKey) as Observable<T[]>;
    }

    this.ensureDocumentAccessChannel();

    const ownType = ACCESS_CONTROLLED_TABLES[table];
    const watchedTypes = new Set([...(ownType ? [ownType] : []), ...(accessTypes ?? [])]);

    const observable = new Observable<T[]>(subscriber => {
      const fetch = async () => {
        const baseQuery = this.supabase.from(table).select();
        const query = queryFn ? queryFn(baseQuery) : baseQuery;
        const { data, error } = await query;
        if (error) {
          subscriber.error(error);
        } else {
          subscriber.next((data ?? []) as T[]);
        }
      };

      // Initial fetch
      fetch();

      // Re-fetch when the watched table itself changes. A view is in no
      // publication and emits nothing; its triggerTables carry its changes.
      const channel = VIEWS.has(table)
        ? null
        : this.supabase
          .channel(this.channelName(`${table}:${cacheKey ?? 'watch'}`))
          .on('postgres_changes', { event: '*', schema: 'public', table }, () => fetch())
          .subscribe();

      if (channel) this.channels.push(channel);

      // Re-fetch when related tables change (e.g. combatant_attributes for combatants)
      const triggerChannels: RealtimeChannel[] = [];
      if (triggerTables) {
        for (const trigger of triggerTables) {
          const { table: triggerTable, when } = typeof trigger === 'string' ? { table: trigger, when: undefined } : trigger;
          const triggerChannel = this.supabase
            .channel(this.channelName(`${triggerTable}:trigger-for-${table}:${cacheKey ?? 'watch'}`))
            .on('postgres_changes', { event: '*', schema: 'public', table: triggerTable }, (payload: any) => {
              if (!when || when(payload)) {
                fetch();
              }
            })
            .subscribe();
          triggerChannels.push(triggerChannel);
          this.channels.push(triggerChannel);
        }
      }

      // Re-fetch when access rights change for this specific entity type.
      // Only tables in ACCESS_CONTROLLED_TABLES are subscribed; other tables
      // (rules, timelines, etc.) are unaffected and are not re-fetched.
      const docAccessSub = watchedTypes.size
        ? this.documentAccessChanges$.pipe(
            filter(type => watchedTypes.has(type)),
          ).subscribe(() => fetch())
        : null;

      return () => {
        if (channel) {
          this.supabase.removeChannel(channel);
          const idx = this.channels.indexOf(channel);
          if (idx >= 0) this.channels.splice(idx, 1);
        }
        for (const tc of triggerChannels) {
          this.supabase.removeChannel(tc);
          const tcIdx = this.channels.indexOf(tc);
          if (tcIdx >= 0) this.channels.splice(tcIdx, 1);
        }
        docAccessSub?.unsubscribe();
        this.forget(cacheKey, observable);
      };
    }).pipe(
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    if (cacheKey) {
      this.cache.set(cacheKey, observable);
    }

    return observable;
  }


  /**
   * Watch a single row by ID. Emits the row or null.
   *
   * Watchers of the same row (and select) share one observable and channel,
   * so the first one to leave does not remove the channel of the others.
   */
  watchOne<T>(
    table: TableName,
    id: string,
    selectQuery?: string,
  ): Observable<T | null> {
    const key = `one:${table}:${id}:${selectQuery ?? '*'}`;
    const cached = this.cache.get(key);
    if (cached) {
      return cached as Observable<T | null>;
    }

    const observable = new Observable<T | null>(subscriber => {
      const fetch = async () => {
        // Not every table has an `id` column (combat_tokens is keyed by
        // combatant), so the union of all tables cannot be filtered on it.
        const { data, error } = await this.supabase
          .from(table as 'people')
          .select(selectQuery ?? '*')
          .eq('id', id)
          .single();
        if (error) {
          subscriber.error(error);
        } else {
          subscriber.next(data as T | null);
        }
      };

      fetch();

      const channel = this.supabase
        .channel(this.channelName(`${table}:${id}`))
        .on(
          'postgres_changes',
          { event: '*', schema: 'public', table, filter: `id=eq.${id}` },
          () => fetch(),
        )
        .subscribe();

      this.channels.push(channel);

      return () => {
        this.supabase.removeChannel(channel);
        const idx = this.channels.indexOf(channel);
        if (idx >= 0) this.channels.splice(idx, 1);
        this.forget(key, observable);
      };
    }).pipe(
      shareReplay({ bufferSize: 1, refCount: true }),
    );

    this.cache.set(key, observable);
    return observable;
  }


  /**
   * Broadcast an access change to all connected clients.
   * Called from EditAccessComponent after saving so that users who lost
   * access see the entity disappear without a page reload.
   *
   * Uses Supabase broadcast (client-to-client) which is NOT subject to RLS,
   * unlike postgres_changes which can silently drop DELETE events when the
   * affected user's SELECT policy no longer matches the deleted row.
   */
  broadcastAccessChange(entityType: string): void {
    this.supabase
      .channel('access-changes')
      .send({
        type: 'broadcast',
        event: 'access-changed',
        payload: { entity_type: entityType },
      });
    // Broadcast skips its sender (realtime-js `self: false`), and the sender's
    // pg listener only sees grants to itself, so re-run this client's watches here.
    this.documentAccessChanges$.next(entityType);
  }


  /**
   * A channel name no other channel has. realtime-js keeps a leaving channel
   * under its name until the server confirms the leave, and channel(name)
   * hands that one back: a watch subscribed again in the meantime (a route
   * change destroys and creates components in the same tick) would get a
   * channel that never receives anything, or throw when adding a listener
   * to a joined one. Sharing is the cache's job, not the channel name's.
   */
  private channelName(name: string): string {
    return `realtime:${name}:${++this.channelSeq}`;
  }


  /** Drops a cached watch once nobody watches it, so the cache does not grow. */
  private forget(key: string | undefined, observable: Observable<any>): void {
    if (key && this.cache.get(key) === observable) {
      this.cache.delete(key);
    }
  }


  ngOnDestroy(): void {
    this.channels.forEach(ch => this.supabase.removeChannel(ch));
    this.channels = [];
    this.cache.clear();
    this.documentAccessChanges$.complete();
    this.documentAccessChannelReady = false;
  }


  /**
   * Sets up two listeners for document_access changes:
   *
   * 1. postgres_changes filtered by user_id — reliably catches INSERT events
   *    (grants) because the new row matches the user's SELECT policy.
   *
   * 2. Broadcast channel — catches all access changes including revocations.
   *    Broadcast is not subject to RLS, so DELETE events always arrive.
   *    The re-fetch then goes through RLS which naturally excludes entities
   *    the user no longer has access to.
   */
  private ensureDocumentAccessChannel(): void {
    if (this.documentAccessChannelReady) return;
    this.documentAccessChannelReady = true;

    // postgres_changes for INSERT (grants) — filtered to current user
    this.supabase.auth.getSession().then(({ data: { session } }) => {
      const userId = session?.user?.id;
      if (!userId) return;

      const pgChannel = this.supabase
        .channel('realtime:document_access:pg')
        .on(
          'postgres_changes',
          {
            event: 'INSERT',
            schema: 'public',
            table: 'document_access',
            filter: `user_id=eq.${userId}`,
          },
          (payload: any) => {
            const entityType: string | undefined = payload.new?.entity_type;
            if (entityType) {
              this.documentAccessChanges$.next(entityType);
            }
          },
        )
        .subscribe();

      this.channels.push(pgChannel);
    });

    // Broadcast channel for revocations — not subject to RLS
    const broadcastChannel = this.supabase
      .channel('access-changes')
      .on('broadcast', { event: 'access-changed' }, (payload: any) => {
        const entityType: string | undefined = payload.payload?.entity_type;
        if (entityType) {
          this.documentAccessChanges$.next(entityType);
        }
      })
      .subscribe();

    this.channels.push(broadcastChannel);
  }
}
