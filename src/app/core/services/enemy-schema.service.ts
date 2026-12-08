import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, defer } from 'rxjs';
import type { EnemySchema } from '@the-eighth/stat-blocks';

import { ApiService } from './api.service';
import { environment } from '../../../environments/environment';

export type EnemySchemaState = EnemySchema | null | 'loading' | 'error';

/**
 * The game system's stat block schema (rules_config.enemy_schema, #82).
 * In core because people show combat_stats with it, too, without loading
 * the enemy library.
 */
@Injectable({
  providedIn: 'root',
})
export class EnemySchemaService {
  private api = inject(ApiService);
  private schema: Promise<EnemySchema | null> | undefined;
  private readonly schemaState = new BehaviorSubject<EnemySchemaState>('loading');
  readonly schema$ = defer(() => {
    void this.getSchema();
    return this.schemaState;
  });


  /** The schema, or null when the game system has none yet. */
  getSchema(): Promise<EnemySchema | null> {
    if (!this.schema) {
      this.schema = (async () => {
        const { data, error } = await (this.api.from('rules_config' as any)
          .select('enemy_schema')
          .eq('tenant', environment.tenant) as any);
        if (error) throw error;
        const schema = data?.[0]?.enemy_schema;
        const result = schema && Array.isArray(schema.fields) ? schema as EnemySchema : null;
        this.schemaState.next(result);
        return result;
      })().catch(error => {
        console.error(error);
        this.schema = undefined;
        this.schemaState.next('error');
        return null;
      });
      this.schemaState.next('loading');
    }
    return this.schema;
  }
}
