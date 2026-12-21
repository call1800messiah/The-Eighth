import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { ApiService } from '../../core/services/api.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';

/**
 * Rules the current user pinned on a character (migration 039). RLS keeps
 * every pin private to its user, so no filter on the user is needed.
 */
@Injectable({ providedIn: 'root' })
export class PinnedRulesService {
  private readonly api = inject(ApiService);
  private readonly realtime = inject(RealtimeService);

  /** The pinned rule ids; one shared watch per person. */
  watch(personId: string): Observable<ReadonlySet<string>> {
    return this.realtime.watch<{ rule_id: string }>(
      'pinned_rules' as any,
      query => query.select('rule_id').eq('person_id', personId),
      `pinned-rules-${personId}`,
    ).pipe(map(rows => new Set(rows.map(row => row.rule_id))));
  }

  /** Pins or unpins; false when the write was refused. */
  async toggle(personId: string, ruleId: string, pinned: boolean): Promise<boolean> {
    const table = this.api.from('pinned_rules' as any) as any;
    const { error } = await (pinned
      ? table.insert({ person_id: personId, rule_id: ruleId })
      : table.delete().eq('person_id', personId).eq('rule_id', ruleId)) as { error: any };
    if (error) {
      console.error('Pinning failed', error);
      return false;
    }
    return true;
  }
}
