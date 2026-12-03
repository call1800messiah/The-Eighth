import type { SupabaseClient } from '@supabase/supabase-js';

import {
  type EnemySchema,
  type FieldError,
  type Stats,
  diffStats,
  mergeStats,
  splitForPerson,
  validateSchema,
  validateStats,
} from '../stat-blocks/index.js';
import { ToolError, mentionLink } from './entities.js';

/**
 * The enemy library (#82) as the assistant sees it: read every enemy, create
 * enemies and variants as drafts, and create draft NPCs from them. RLS
 * (migrations 019, 020) is what enforces "drafts only"; the stat block is
 * checked here with the same validator the app uses, so Claude gets
 * field-level errors instead of a stored mess.
 */

export interface GameSystem {
  tenant: string;
  schema: EnemySchema | null;
  /** Attribute short codes (lep, asp, ...) a person can have. */
  attributeCodes: string[];
}

export interface EnemyInput {
  name: string;
  category?: string | null;
  /** A base's whole stat block, or a variant's overrides. */
  stats: Stats;
  parentId?: string | null;
}

interface EnemyRow {
  id: string;
  name: string;
  category: string | null;
  parent_id: string | null;
  stats: Stats;
  status: 'draft' | 'published';
  owner_id: string | null;
}

const COLUMNS = 'id, name, category, parent_id, stats, status, owner_id';

/** One line per error, with the field path: `attacks[1].tp: must be a dice expression such as 1W6+3`. */
export function describeErrors(errors: FieldError[]): string {
  return errors.map((e) => `- ${e.path || '(stat block)'}: ${e.message}`).join('\n');
}

function failure(error: { code?: string; message: string }, action: string): never {
  if (error.code === '42501') {
    throw new ToolError(`${action}: not allowed. Claude can only create drafts and change its own drafts that a GM has not published yet.`);
  }
  if (error.code === '23503') {
    throw new ToolError(`${action}: a referenced entity does not exist, or an enemy still has variants.`);
  }
  if (error.code === '23514') {
    throw new ToolError(`${action}: ${error.message}.`);
  }
  if (error.code === '22023') {
    throw new ToolError(`${action}: ${error.message}.`);
  }
  throw new Error(`${action}: ${error.message}`);
}


export class EnemyRepository {
  private system: GameSystem | null = null;
  private userId: string | null = null;

  constructor(
    private db: () => Promise<SupabaseClient>,
    private appUrl: URL,
  ) {}

  url(id: string): string {
    return new URL(`/enemies/${id}`, this.appUrl).href;
  }

  personUrl(id: string): string {
    return new URL(`/people/${id}`, this.appUrl).href;
  }

  private async me(): Promise<string> {
    if (!this.userId) {
      const { data, error } = await (await this.db()).auth.getUser();
      if (error || !data.user) throw new Error('No assistant session');
      this.userId = data.user.id;
    }
    return this.userId;
  }

  /**
   * The game system's stat block schema and attribute codes. A deployment
   * holds one game system; if there are several rows, the one with an enemy
   * schema counts.
   */
  async gameSystem(): Promise<GameSystem> {
    if (this.system) return this.system;
    const db = await this.db();
    const { data, error } = await db.from('rules_config').select('tenant, enemy_schema');
    if (error) failure(error, 'Reading the game system');
    const rows = (data ?? []) as { tenant: string; enemy_schema: EnemySchema | null }[];
    const withSchema = rows.filter((row) => row.enemy_schema);
    const row = withSchema.length === 1 ? withSchema[0] : rows.length === 1 ? rows[0] : undefined;
    if (!row) {
      return { tenant: '', schema: null, attributeCodes: [] };
    }
    const schema = row.enemy_schema && validateSchema(row.enemy_schema).length === 0 ? row.enemy_schema : null;
    const { data: attributes, error: attributeError } = await db.from('allowed_attributes')
      .select('short_code').eq('tenant', row.tenant).order('sort_order');
    if (attributeError) failure(attributeError, 'Reading the attributes');
    this.system = {
      tenant: row.tenant,
      schema,
      attributeCodes: ((attributes ?? []) as { short_code: string }[]).map((a) => a.short_code),
    };
    return this.system;
  }

  private async requireSchema(): Promise<EnemySchema> {
    const { schema } = await this.gameSystem();
    if (!schema) {
      throw new ToolError('This game system has no enemy stat block schema yet (rules_config.enemy_schema), so there are no enemies to work with. Tell the GM.');
    }
    return schema;
  }

  // ── Reading ────────────────────────────────────────────────────────────

  private async row(id: string): Promise<EnemyRow> {
    const { data, error } = await (await this.db()).from('enemies').select(COLUMNS).eq('id', id).maybeSingle();
    if (error) failure(error, 'Reading the enemy');
    if (!data) throw new ToolError(`No enemy with id ${id}.`);
    return data as EnemyRow;
  }

  /** The stat block to use: a variant's base merged with its overrides. */
  private async resolved(row: EnemyRow, schema: EnemySchema): Promise<{ stats: Stats; base: EnemyRow | null }> {
    if (!row.parent_id) return { stats: row.stats ?? {}, base: null };
    const base = await this.row(row.parent_id);
    return { stats: mergeStats(schema, base.stats ?? {}, row.stats ?? {}), base };
  }

  /**
   * One enemy for get_entity: the resolved stat block, and for a variant its
   * overrides, its base and what differs; for a base its variants.
   */
  async get(id: string): Promise<Record<string, unknown>> {
    const schema = await this.requireSchema();
    const row = await this.row(id);
    const { stats, base } = await this.resolved(row, schema);
    const result: Record<string, unknown> = {
      type: 'enemy',
      id: row.id,
      name: row.name,
      ...(row.category ? { category: row.category } : {}),
      status: row.status,
      url: this.url(row.id),
      mention: mentionLink('enemy', row.id, row.name),
      stats,
    };
    if (base) {
      result['base'] = { id: base.id, name: base.name, mention: mentionLink('enemy', base.id, base.name) };
      result['overrides'] = row.stats ?? {};
      result['differsFromBase'] = diffStats(schema, base.stats ?? {}, stats);
    } else {
      const { data, error } = await (await this.db()).from('enemies').select('id, name, status').eq('parent_id', row.id).order('name');
      if (error) failure(error, 'Reading the variants');
      result['variants'] = (data ?? []).map((v: any) => ({ id: v.id, name: v.name, status: v.status, mention: mentionLink('enemy', v.id, v.name) }));
    }
    const { unknown } = validateStats(schema, stats);
    if (unknown.length) {
      result['notInSchema'] = unknown;
    }
    return result;
  }

  /** Categories in use, so new enemies reuse the spelling. */
  async categories(): Promise<string[]> {
    const { data, error } = await (await this.db()).from('enemies').select('category');
    if (error) failure(error, 'Reading the categories');
    return [...new Set((data ?? []).map((row: any) => row.category).filter(Boolean) as string[])].sort((a, b) => a.localeCompare(b, 'de'));
  }

  // ── Writing drafts ─────────────────────────────────────────────────────

  /**
   * Checks a stat block before it is stored. No field is required, only the
   * given values are checked. A variant's overrides are checked on their own
   * (null removes, attacks by id) and then merged with the base.
   */
  private async check(schema: EnemySchema, stats: Stats, parentId: string | null): Promise<void> {
    if (parentId) {
      const base = await this.row(parentId);
      if (base.parent_id) {
        throw new ToolError(`${base.name} is itself a variant. Variants are one level deep: use its base (id ${base.parent_id}) as parent_id.`);
      }
      const overrides = validateStats(schema, stats, { partial: true });
      if (overrides.errors.length) {
        throw new ToolError(`The variant's overrides are invalid:\n${describeErrors(overrides.errors)}`);
      }
      const merged = validateStats(schema, mergeStats(schema, base.stats ?? {}, stats));
      if (merged.errors.length) {
        throw new ToolError(`Merged with ${base.name}, the stat block is invalid:\n${describeErrors(merged.errors)}`);
      }
      return;
    }
    const { errors } = validateStats(schema, stats);
    if (errors.length) {
      throw new ToolError(`The stat block is invalid:\n${describeErrors(errors)}\nCall describe_enemy_schema for the fields.`);
    }
  }

  async sameName(name: string): Promise<{ id: string; name: string; status: string }[]> {
    const pattern = name.trim().replace(/[\\%_]/g, (c) => `\\${c}`);
    const { data, error } = await (await this.db()).from('enemies').select('id, name, status').ilike('name', pattern);
    if (error) failure(error, 'Checking for duplicates');
    return (data ?? []) as { id: string; name: string; status: string }[];
  }

  async createDraft(input: EnemyInput): Promise<{ id: string; warnings: string[] }> {
    const schema = await this.requireSchema();
    const parentId = input.parentId ?? null;
    await this.check(schema, input.stats, parentId);
    const { data, error } = await (await this.db()).from('enemies').insert({
      name: input.name.trim(),
      category: input.category?.trim() || null,
      parent_id: parentId,
      stats: input.stats,
      status: 'draft',
      owner_id: await this.me(),
    }).select('id').single();
    if (error) failure(error, 'Creating the enemy');
    return { id: (data as { id: string }).id, warnings: this.unknownWarning(schema, input.stats) };
  }

  /** Name, category and stats of one of Claude's draft enemies. stats replaces what is stored. */
  async updateDraft(id: string, changes: { name?: string; category?: string | null; stats?: Stats }): Promise<string[]> {
    const schema = await this.requireSchema();
    const row = await this.row(id);
    if (row.status !== 'draft' || row.owner_id !== await this.me()) {
      throw new ToolError(`${row.name} is not one of Claude's drafts (it is ${row.status === 'draft' ? 'someone else\'s draft' : 'published'}), so it cannot be changed here. Suggest the change to the GM instead.`);
    }
    const update: Record<string, unknown> = {};
    if (changes.name !== undefined) update['name'] = changes.name.trim();
    if (changes.category !== undefined) update['category'] = changes.category?.trim() || null;
    if (changes.stats !== undefined) {
      await this.check(schema, changes.stats, row.parent_id);
      update['stats'] = changes.stats;
    }
    if (Object.keys(update).length) {
      const { error } = await (await this.db()).from('enemies').update(update).eq('id', id);
      if (error) failure(error, 'Updating the enemy');
    }
    return changes.stats ? this.unknownWarning(schema, changes.stats) : [];
  }

  /**
   * A draft person with the enemy's resolved stat block: attributes, linked
   * feats, optionally special rules as a note, the rest as combat_stats. A
   * copy, not linked to the enemy afterwards.
   */
  async createPerson(enemyId: string, name: string | undefined, markdownAsInfo: boolean): Promise<{ id: string; name: string }> {
    const schema = await this.requireSchema();
    const { attributeCodes } = await this.gameSystem();
    const row = await this.row(enemyId);
    const { stats } = await this.resolved(row, schema);
    const split = splitForPerson(schema, stats, attributeCodes, { markdownAsInfo });
    const personName = (name ?? row.name).trim();
    const { data, error } = await (await this.db()).rpc('create_person_with_stats', {
      p_name: personName,
      p_combat_stats: split.combatStats,
      p_attributes: split.attributes,
      p_feat_ids: split.featIds,
      p_infos: split.infos.map((info) => ({ content: `**${info.label}**\n\n${info.text}` })),
      p_status: 'draft',
    });
    if (error) failure(error, 'Creating the person');
    return { id: data as string, name: personName };
  }

  private unknownWarning(schema: EnemySchema, stats: Stats): string[] {
    const { unknown } = validateStats(schema, stats, { partial: true });
    return unknown.length
      ? [`These keys are not in the schema and are shown as "other": ${unknown.join(', ')}. Check describe_enemy_schema if they were meant as fields.`]
      : [];
  }
}
