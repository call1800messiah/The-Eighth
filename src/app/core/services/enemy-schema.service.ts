import { Injectable, inject } from '@angular/core';
import type { EnemySchema } from '@the-eighth/stat-blocks';

import { ApiService } from './api.service';
import { environment } from '../../../environments/environment';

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


  /** The schema, or null when the game system has none yet. */
  getSchema(): Promise<EnemySchema | null> {
    if (!this.schema) {
      this.schema = (async () => {
        const { data, error } = await (this.api.from('rules_config' as any)
          .select('enemy_schema')
          .eq('tenant', environment.tenant) as any);
        if (error) {
          // Not cached: the next call asks again instead of the session
          // treating one failed read as "no schema".
          console.error(error);
          this.schema = undefined;
          return null;
        }
        const schema = data?.[0]?.enemy_schema;
        return schema && Array.isArray(schema.fields) ? schema as EnemySchema : null;
      })();
    }
    return this.schema;
  }
}
