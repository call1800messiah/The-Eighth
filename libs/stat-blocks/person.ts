import { EnemySchema, Stats } from './types.js';
import { isRecord } from './validate.js';

/** The rule category whose references become person_feats rows. */
export const FEAT_CATEGORY = 'feat';

export interface PersonSplit {
  /** person_attributes rows: current and max both get the value. */
  attributes: { type: string; value: number }[];
  /** Linked feat candidates, including the field and name for a missing rule. */
  featRefs: { field: string; rule_id: string; name: string }[];
  /** Markdown fields as info boxes, when asked for. */
  infos: { label: string; text: string }[];
  /** Everything else, for people.combat_stats (same shape as the stat block). */
  combatStats: Stats;
}

export interface SplitOptions {
  /** Move Markdown fields (special rules) into info boxes instead of combat_stats. */
  markdownAsInfo?: boolean;
}

/**
 * How "create NPC from enemy" distributes a resolved stat block over a
 * person (#82):
 *
 * - `number` fields whose key is an attribute short code become attributes
 *   (rounded, as person_attributes holds integers). A `dice` or `text` field
 *   with such a key (INI 16+1W6, GS 4/5/20) does not fit there and stays in
 *   combat stats.
 * - Linked feats carry their stored name to the database, which can fall
 *   back to it. Name-only references stay in combat stats.
 * - Everything else, unknown keys included, goes to combat stats.
 */
export function splitForPerson(
  schema: EnemySchema,
  stats: Stats,
  attributeCodes: readonly string[],
  options: SplitOptions = {},
): PersonSplit {
  const codes = new Set(attributeCodes);
  const combatStats: Stats = structuredClone(stats ?? {});
  const result: PersonSplit = { attributes: [], featRefs: [], infos: [], combatStats };

  for (const field of schema.fields) {
    const value = combatStats[field.key];
    if (value === undefined || value === null) continue;

    if (field.type === 'number' && codes.has(field.key) && typeof value === 'number' && Number.isFinite(value)) {
      result.attributes.push({ type: field.key, value: Math.round(value) });
      delete combatStats[field.key];
    } else if (field.type === 'rule_refs' && field.category === FEAT_CATEGORY && Array.isArray(value)) {
      const byName: unknown[] = [];
      for (const ref of value) {
        if (isRecord(ref) && typeof ref['ruleId'] === 'string' && ref['ruleId'] && typeof ref['name'] === 'string') {
          result.featRefs.push({ field: field.key, rule_id: ref['ruleId'], name: ref['name'] });
        } else {
          byName.push(ref);
        }
      }
      if (byName.length) combatStats[field.key] = byName;
      else delete combatStats[field.key];
    } else if (field.type === 'markdown' && options.markdownAsInfo && typeof value === 'string' && value.trim()) {
      result.infos.push({ label: field.label ?? field.key, text: value });
      delete combatStats[field.key];
    }
  }
  return result;
}
