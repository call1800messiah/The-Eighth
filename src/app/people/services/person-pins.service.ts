import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { ApiService } from '../../core/services/api.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';

/**
 * People the current user pinned to their Übersicht (migration 046). RLS keeps
 * every pin private to its user, so no filter on the user is needed.
 */
@Injectable({ providedIn: 'root' })
export class PersonPinsService {
  private readonly api = inject(ApiService);
  private readonly realtime = inject(RealtimeService);

  /**
   * The ids of the pinned people, oldest pin first. Pins are a convenience:
   * when they cannot be read (an image ahead of migration 046, a network
   * error) this reads as no pins, so the page around them still shows.
   */
  watch(): Observable<string[]> {
    return this.realtime.watch<{ person_id: string }>(
      'person_pins' as any,
      query => query.select('person_id').order('created_at'),
      'person-pins',
    ).pipe(
      map(rows => rows.map(row => row.person_id)),
      catchError(error => {
        console.error('Reading pins failed', error);
        return of([]);
      }),
    );
  }

  /** Pins or unpins; false when the write was refused. */
  async toggle(personId: string, pinned: boolean): Promise<boolean> {
    const table = this.api.from('person_pins' as any) as any;
    const { error } = await (pinned
      // Pinned meanwhile elsewhere (another tab): already done, not an error.
      ? table.upsert({ person_id: personId }, { onConflict: 'user_id,person_id', ignoreDuplicates: true })
      : table.delete().eq('person_id', personId)) as { error: any };
    if (error) {
      console.error('Pinning failed', error);
      return false;
    }
    return true;
  }
}
