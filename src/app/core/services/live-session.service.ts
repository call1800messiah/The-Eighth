import { Injectable, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { of } from 'rxjs';
import { catchError, distinctUntilChanged, map, switchMap } from 'rxjs/operators';

import { AuthService } from './auth.service';
import { RealtimeService } from './supabase-realtime.service';

export interface LiveSession {
  flowId: string;
  title: string;
}

/**
 * The story-beat session that is running right now (not stopped), for the
 * shell's Live chip. Sessions are GM-only by RLS, so players never watch.
 * If several run, the one started last counts.
 */
@Injectable({ providedIn: 'root' })
export class LiveSessionService {
  private readonly auth = inject(AuthService);
  private readonly realtime = inject(RealtimeService);

  readonly live = toSignal(
    this.auth.user$.pipe(
      map(user => !!user?.isGM),
      distinctUntilChanged(),
      switchMap(isGM => isGM
        ? this.realtime.watch<any>(
          'beat_sessions',
          query => query
            .select('flow_id, started_at, flows(title)')
            .is('paused_at', null)
            .order('started_at', { ascending: false })
            .limit(1),
          'live-session',
          // A renamed flow changes the chip's title.
          ['beat_sessions', 'flows'],
        ).pipe(map(rows => rows[0]
          ? { flowId: rows[0].flow_id as string, title: (rows[0].flows?.title as string | null) || 'Session' }
          : null))
        : of(null)),
      // A failed fetch must not break the frame that reads this signal.
      catchError(() => of(null)),
    ),
    { initialValue: null as LiveSession | null },
  );
}
