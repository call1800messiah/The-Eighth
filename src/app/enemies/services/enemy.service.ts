import { Injectable, inject } from '@angular/core';
import { Observable, Subject, combineLatest, merge, of } from 'rxjs';
import { catchError, distinctUntilChanged, filter, map, scan, shareReplay, startWith, switchMap } from 'rxjs/operators';
import { EnemySchema, PersonSplit, SplitOptions, Stats, diffStats, mergeStats, splitForPerson } from '@the-eighth/stat-blocks';

import type { Enemy, RevealedEnemy, RuleChoice } from '../models/enemy';
import { gmUserId } from '../../auth/models/auth-user';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { DataService } from '../../core/services/data.service';
import { EnemySchemaService } from '../../core/services/enemy-schema.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { DisplayImageService } from '../../core/services/display-image.service';
import type { DisplayImages } from '../../core/models/image';
import { IMAGE_WIDTH, StorageService } from '../../core/services/storage.service';
import { UtilService } from '../../core/services/util.service';
import { RulesService } from '../../rules/services/rules.service';
import { environment } from '../../../environments/environment';
import type { Json } from '../../../types/supabase';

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
 * rules_config.enemy_schema; RLS hides the table from players, who read the
 * types shared with them from the revealed_enemies view.
 */
@Injectable({
  providedIn: 'root',
})
export class EnemyService {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private data = inject(DataService);
  private displayImages = inject(DisplayImageService);
  private realtime = inject(RealtimeService);
  private rules = inject(RulesService);
  private schemas = inject(EnemySchemaService);
  private storage = inject(StorageService);

  static readonly collection = 'enemies' as const;
  readonly schema$ = this.schemas.schema$;
  /**
   * Rows just saved here. They are applied at once: a save writes the whole
   * stat block, so an edit started before the re-fetch would undo this one.
   */
  private readonly saved$ = new Subject<{ id: string }>();
  private readonly enemies$ = this.auth.user$.pipe(
    distinctUntilChanged((previous, current) => previous?.id === current?.id && gmUserId(previous) === gmUserId(current)),
    switchMap(user => {
      if (!user) return of(undefined);
      if (!gmUserId(user)) return of<Enemy[]>([]);
      return combineLatest([
        this.schema$.pipe(filter((schema): schema is EnemySchema | null => typeof schema !== 'string')),
        merge(
          this.realtime.watch<any>(EnemyService.collection).pipe(map(fetched => () => fetched)),
          this.saved$.pipe(map(saved => (rows: any[] | undefined) =>
            rows?.map(row => row.id === saved.id ? { ...row, ...saved } : row))),
        ).pipe(
          scan((rows, change) => change(rows), undefined as any[] | undefined),
          filter(rows => rows !== undefined),
        ),
        this.displayImages.watch('enemy'),
      ]).pipe(
        map(([schema, rows, displayImages]) => this.transform(schema ?? NO_FIELDS, rows, displayImages)),
        catchError(error => {
          console.error(error);
          return of('error' as const);
        }),
        // Clear the previous GM's rows while the new query is in flight.
        startWith(undefined),
      );
    }),
    shareReplay({ bufferSize: 1, refCount: true }),
  );


  /** The game system's stat block schema, or null when it has none yet. */
  getSchema(): Promise<EnemySchema | null> {
    return this.schemas.getSchema();
  }


  /** Every enemy, sorted by name, variants resolved and attached to their base. */
  getEnemies(): Observable<Enemy[]> {
    return this.enemies$.pipe(map(rows => Array.isArray(rows) ? rows : []));
  }


  /** The types shared with this player: name, category and image, sorted by name (migration 044). */
  getRevealedEnemies(): Observable<RevealedEnemy[]> {
    return this.realtime.watch<any>(
      'revealed_enemies' as any, undefined, 'revealed-enemies', undefined,
      // An image has its own access.
      ['image'],
    ).pipe(map(rows => rows
      .map(row => ({
        id: row.id,
        name: row.name,
        category: row.category ?? null,
        image: row.image_path ? this.storage.getImageURL(row.image_path, IMAGE_WIDTH.large) : null,
      }))
      .sort(UtilService.orderByName)));
  }


  /** undefined while loading, null once loaded if the row is unavailable. */
  getEnemyById(id: string): Observable<Enemy | null | undefined | 'error'> {
    return this.enemies$.pipe(map(rows => Array.isArray(rows)
      ? rows.find(enemy => enemy.id === id) ?? null
      : rows));
  }


  /** Rules a rule_refs field of this category can link, sorted by name. */
  getRuleChoices(category: string): Observable<RuleChoice[]> {
    return this.rules.getDynamicRules().pipe(
      map((rules) => rules
        .filter((rule: any) => rule.type === category)
        .map((rule: any) => ({ id: rule.id, name: rule.name }))),
    );
  }


  async store(input: EnemyInput, id?: string): Promise<{ success: boolean; id?: string }> {
    const row: any = {
      name: input.name.trim(),
      category: input.category?.trim() || null,
      stats: input.stats ?? {},
    };
    if (input.parentId !== undefined) {
      row.parent_id = input.parentId;
    }
    const result = await this.data.store(row, EnemyService.collection, id);
    if (result.success && id) {
      this.saved$.next({ ...row, id });
      // Players read a view, which has no change events of its own.
      this.realtime.broadcastAccessChange('enemy');
    }
    return result;
  }


  /**
   * How "create NPC" would distribute the enemy's resolved stat block over a
   * person: attributes, feats, info boxes, combat_stats (see splitForPerson).
   */
  async npcSplit(enemy: Enemy, options: SplitOptions = {}): Promise<PersonSplit | null> {
    const schema = await this.getSchema();
    if (!schema) return null;
    const codes = await this.attributeCodes();
    return codes === null ? null : splitForPerson(schema, enemy.stats, codes, options);
  }


  /**
   * The attribute short codes of the tenant, from the allowed_attributes
   * table: create_person_with_stats checks against it, and the MCP server
   * reads it too, so both split a stat block the same way.
   */
  private async attributeCodes(): Promise<string[] | null> {
    try {
      const { data, error } = await this.api.from('allowed_attributes')
        .select('short_code')
        .eq('tenant', environment.tenant);
      if (error) throw error;
      return (data ?? []).map(row => row.short_code);
    } catch (error) {
      console.error(error);
      return null;
    }
  }


  /**
   * Creates a person from the enemy's resolved stat block, in one
   * transaction (create_person_with_stats, migration 020). The person is a
   * copy: it is not linked to the enemy afterwards. Resolves with its id.
   */
  async createNpc(enemy: Enemy, name: string, options: SplitOptions = {}): Promise<string | null> {
    const split = await this.npcSplit(enemy, options);
    if (!split) return null;
    const { data, error } = await this.api.rpc('create_person_with_stats', {
      p_name: name.trim(),
      p_combat_stats: split.combatStats as Json,
      p_attributes: split.attributes,
      p_feat_refs: split.featRefs,
      p_rule_names: split.ruleNames as unknown as Json,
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
   * stat blocks. The database checks the family membership and the inputs
   * to the merge under lock before it flattens any variant.
   */
  async delete(enemy: Enemy, variants: 'delete' | 'flatten' = 'delete'): Promise<boolean> {
    const flatten = variants === 'flatten' && enemy.variants.length > 0;
    const { error } = await this.api.rpc('delete_enemy', {
      p_id: enemy.id,
      p_variants: enemy.variants.map(variant => flatten
        ? { id: variant.id, stats: variant.stats, own_stats: variant.ownStats }
        : { id: variant.id }) as Json,
      p_flatten: flatten,
      ...(flatten && { p_base_stats: enemy.ownStats as Json }),
    });
    if (error) {
      console.error(error);
      return false;
    }
    this.realtime.broadcastAccessChange('enemy');
    return true;
  }


  private transform(schema: EnemySchema, rows: any[], displayImages: Map<string, DisplayImages>): Enemy[] {
    const enemies: Enemy[] = rows.map((row) => {
      const cover = displayImages.get(row.id)?.cover;
      return {
        id: row.id,
        name: row.name,
        category: row.category ?? null,
        image: cover ? this.storage.getImageURL(cover.path, IMAGE_WIDTH.large) : null,
        ...(cover && { imageId: cover.imageId }),
        parentId: row.parent_id ?? null,
        ownStats: row.stats ?? {},
        stats: row.stats ?? {},
        differs: [],
        status: row.status ?? 'published',
        owner: row.owner_id ?? null,
        collection: EnemyService.collection,
        access: [],
        variants: [],
      };
    });

    const byId = new Map(enemies.map((enemy) => [enemy.id, enemy]));
    for (const enemy of enemies) {
      const base = enemy.parentId ? byId.get(enemy.parentId) : undefined;
      if (!base) continue;
      enemy.base = { id: base.id, name: base.name, stats: base.ownStats };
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
