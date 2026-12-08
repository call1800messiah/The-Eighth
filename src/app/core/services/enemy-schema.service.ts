import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, defer } from 'rxjs';
import type { EnemySchema } from '@the-eighth/stat-blocks';

import { ApiService } from './api.service';
import { validCombatRollRules, type CombatRollRules } from './combat-roll-rules';
import { DEFAULT_THRESHOLDS, validThresholds } from './health-thresholds';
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
  private config: Promise<{
    schema: EnemySchema | null;
    thresholds: number[];
    rollRules: CombatRollRules;
  }> | undefined;
  private readonly schemaState = new BehaviorSubject<EnemySchemaState>('loading');
  readonly schema$ = defer(() => {
    void this.getSchema();
    return this.schemaState;
  });


  /** The schema, or null when the game system has none yet. */
  getSchema(): Promise<EnemySchema | null> {
    if (!this.schema) {
      this.schema = this.load().then(config => {
        this.schemaState.next(config.schema);
        return config.schema;
      }).catch(error => {
        console.error(error);
        this.schema = undefined;
        this.schemaState.next('error');
        return null;
      });
      this.schemaState.next('loading');
    }
    return this.schema;
  }

  /**
   * Percentages at which players see an enemy's condition change; [75, 50, 25]
   * unless the tenant sets valid others. A failed read returns the defaults
   * without remembering the failure, so the next call tries again.
   */
  async getHealthThresholds(): Promise<number[]> {
    try {
      return (await this.load()).thresholds;
    } catch (error) {
      console.error(error);
      return [...DEFAULT_THRESHOLDS];
    }
  }

  /** Crit and fumble rules for attack and parry rolls (#84); the default on a failed read, which is not kept. */
  async getCombatRollRules(): Promise<CombatRollRules> {
    try {
      return (await this.load()).rollRules;
    } catch (error) {
      console.error(error);
      return validCombatRollRules(null);
    }
  }

  /** One read of the tenant's rules_config row, shared by the getters; a failure is not kept. */
  private load() {
    if (!this.config) {
      this.config = (async () => {
        const { data, error } = await (this.api.from('rules_config' as any)
          .select('enemy_schema, health_thresholds, combat_roll_rules')
          .eq('tenant', environment.tenant) as any);
        if (error) throw error;
        const schema = data?.[0]?.enemy_schema;
        return {
          schema: schema && Array.isArray(schema.fields) ? schema as EnemySchema : null,
          thresholds: validThresholds(data?.[0]?.health_thresholds),
          rollRules: validCombatRollRules(data?.[0]?.combat_roll_rules),
        };
      })();
      this.config.catch(() => this.config = undefined);
    }
    return this.config;
  }
}
