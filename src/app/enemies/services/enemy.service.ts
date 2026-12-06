import { Injectable, inject } from '@angular/core';
import { BehaviorSubject, Observable, combineLatest, from } from 'rxjs';
import { map } from 'rxjs/operators';
import { EnemySchema, PersonSplit, SplitOptions, Stats, diffStats, mergeStats, splitForPerson } from '@the-eighth/stat-blocks';

import type { Enemy, RuleChoice } from '../models/enemy';
import { ApiService } from '../../core/services/api.service';
import { DataService } from '../../core/services/data.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { IMAGE_WIDTH, StorageService } from '../../core/services/storage.service';
import { UtilService } from '../../core/services/util.service';
import { RulesService } from '../../rules/services/rules.service';
import { environment } from '../../../environments/environment';

const NO_FIELDS: EnemySchema = { fields: [] };

export interface EnemyInput {
  name: string;
  category: string | null;
  parentId?: string | null;
  /** A base's whole stat block, or a variant's overrides. */
  stats: Stats;
}

/**
 * The GM-only enemy library (#82). The stat block fields come from
 * rules_config.enemy_schema; RLS hides the table from players.
 */
@Injectable({
  providedIn: 'root',
})
export class EnemyService {
  private api = inject(ApiService);
  private data = inject(DataService);
  private realtime = inject(RealtimeService);
  private rules = inject(RulesService);
  private storage = inject(StorageService);

  static readonly collection = 'enemies';
  private enemies$: BehaviorSubject<Enemy[]>;
  private schema: Promise<EnemySchema | null>;


  /** The game system's stat block schema, or null when it has none yet. */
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


  /** Every enemy, sorted by name, variants resolved and attached to their base. */
  getEnemies(): Observable<Enemy[]> {
    if (!this.enemies$) {
      this.enemies$ = new BehaviorSubject<Enemy[]>([]);
      combineLatest([
        from(this.getSchema()),
        this.realtime.watch<any>(EnemyService.collection, undefined, EnemyService.collection),
      ]).pipe(
        map(([schema, rows]) => this.transform(schema ?? NO_FIELDS, rows)),
      ).subscribe((enemies) => this.enemies$.next(enemies));
    }
    return this.enemies$.asObservable();
  }


  getEnemyById(id: string): Observable<Enemy | undefined> {
    return this.getEnemies().pipe(map((enemies) => enemies.find((enemy) => enemy.id === id)));
  }


  /** Rules a rule_refs field of this category can link, sorted by name. */
  getRuleChoices(category: string): Observable<RuleChoice[]> {
    return this.rules.getDynamicRules().pipe(
      map((rules) => rules
        .filter((rule: any) => rule.type === category)
        .map((rule: any) => ({ id: rule.id, name: rule.name }))),
    );
  }


  store(input: EnemyInput, id?: string): Promise<{ success: boolean; id?: string }> {
    const row: any = {
      name: input.name.trim(),
      category: input.category?.trim() || null,
      stats: input.stats ?? {},
    };
    if (input.parentId !== undefined) {
      row.parent_id = input.parentId;
    }
    return this.data.store(row, EnemyService.collection, id);
  }


  /**
   * How "create NPC" would distribute the enemy's resolved stat block over a
   * person: attributes, feats, info boxes, combat_stats (see splitForPerson).
   */
  async npcSplit(enemy: Enemy, options: SplitOptions = {}): Promise<PersonSplit | null> {
    const schema = await this.getSchema();
    if (!schema) return null;
    return splitForPerson(schema, enemy.stats, await this.attributeCodes(), options);
  }


  /**
   * The attribute short codes of the tenant, from the allowed_attributes
   * table: create_person_with_stats checks against it, and the MCP server
   * reads it too, so both split a stat block the same way.
   */
  private async attributeCodes(): Promise<string[]> {
    const { data, error } = await (this.api.from('allowed_attributes' as any)
      .select('short_code')
      .eq('tenant', environment.tenant) as any);
    if (error) {
      console.error(error);
      return [];
    }
    return ((data ?? []) as { short_code: string }[]).map((row) => row.short_code);
  }


  /**
   * Creates a person from the enemy's resolved stat block, in one
   * transaction (create_person_with_stats, migration 020). The person is a
   * copy: it is not linked to the enemy afterwards. Resolves with its id.
   */
  async createNpc(enemy: Enemy, name: string, options: SplitOptions = {}): Promise<string | null> {
    const split = await this.npcSplit(enemy, options);
    if (!split) return null;
    const { data, error } = await this.api.rpc('create_person_with_stats' as any, {
      p_name: name.trim(),
      p_combat_stats: split.combatStats,
      p_attributes: split.attributes,
      p_feat_ids: split.featIds,
      p_infos: split.infos.map((info) => ({ content: `**${info.label}**\n\n${info.text}` })),
    });
    if (error) {
      console.error(error);
      return null;
    }
    return data as string;
  }


  /**
   * Deletes an enemy. A base with variants needs a decision first: delete
   * them too, or flatten them into standalone enemies with their resolved
   * stat blocks. The variants are dealt with before the base, so the
   * database (which refuses to delete a base with variants) never loses one
   * half-way.
   */
  async delete(enemy: Enemy, variants: 'delete' | 'flatten' = 'delete'): Promise<boolean> {
    for (const variant of enemy.variants) {
      const ok = variants === 'flatten'
        ? (await this.data.store({ parent_id: null, stats: variant.stats }, EnemyService.collection, variant.id)).success
        : await this.data.delete(variant.id, EnemyService.collection);
      if (!ok) return false;
    }
    return this.data.delete(enemy.id, EnemyService.collection);
  }



  private transform(schema: EnemySchema, rows: any[]): Enemy[] {
    const enemies: Enemy[] = rows.map((row) => ({
      id: row.id,
      name: row.name,
      category: row.category ?? null,
      image: row.image ? this.storage.getImageURL(row.image, IMAGE_WIDTH.large) : null,
      parentId: row.parent_id ?? null,
      ownStats: row.stats ?? {},
      stats: row.stats ?? {},
      differs: [],
      status: row.status ?? 'published',
      owner: row.owner_id ?? null,
      variants: [],
    }));

    const byId = new Map(enemies.map((enemy) => [enemy.id, enemy]));
    for (const enemy of enemies) {
      const base = enemy.parentId ? byId.get(enemy.parentId) : undefined;
      if (!base) continue;
      enemy.base = { id: base.id, name: base.name };
      enemy.stats = mergeStats(schema, base.ownStats, enemy.ownStats);
      enemy.differs = diffStats(schema, base.ownStats, enemy.stats);
      base.variants.push(enemy);
    }
    for (const enemy of enemies) {
      enemy.variants.sort(UtilService.orderByName);
    }
    return enemies.sort(UtilService.orderByName);
  }
}
