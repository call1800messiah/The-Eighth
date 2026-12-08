import { EnemySchema, Stats } from './types.js';
import { isRecord } from './validate.js';

/** The rule category whose references become person_feats rows. */
export const FEAT_CATEGORY = 'feat';

export interface PersonSplit {
  /** person_attributes rows: current and max both get the value. */
  attributes: { type: string; value: number }[];
  /** Linked feat candidates, including the field and name for a missing rule. */
  featRefs: { field: string; rule_id: string; name: string }[];
  /**
   * Entries the database matches to rules by name (create_person_with_stats,
   * migration 028): tags with `categories` and name-only rule references.
   * Whatever matches no rule goes back into combat_stats[field] as `fallback`.
   */
  ruleNames: RuleName[];
  /** Markdown fields as info boxes, when asked for. */
  infos: { label: string; text: string }[];
  /** Everything else, for people.combat_stats (same shape as the stat block). */
  combatStats: Stats;
}

/** One entry to match to a rule by name, in the first category that has it. */
export interface RuleName {
  field: string;
  categories: string[];
  /** The whole entry, tried first: rule names can end in a number. */
  entry: string;
  /** The entry without a trailing number, tried next. */
  name: string;
  /** The trailing number: a skill's value, an advantage's level. Null if there is none. */
  value: number | null;
  /** What goes back into combat_stats[field] when no rule matches. */
  fallback: unknown;
}

/** "Schwimmen 6" → name "Schwimmen", value 6; "Blutrausch" → value null. */
export function parseRuleEntry(entry: string): { name: string; value: number | null } {
  const text = entry.trim();
  const match = /^(.*\S)\s+([+-]?\d+)$/.exec(text);
  return match ? { name: match[1], value: Number(match[2]) } : { name: text, value: null };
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
 *   back to it. Name-only feats, and the entries of tags fields with
 *   `categories` (Talente, Vor-/Nachteile), go to the database as names to
 *   match to rules; what matches nothing comes back into combat stats.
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
  const result: PersonSplit = { attributes: [], featRefs: [], ruleNames: [], infos: [], combatStats };

  for (const field of schema.fields) {
    const value = combatStats[field.key];
    if (value === undefined || value === null) continue;

    if (field.type === 'number' && codes.has(field.key) && typeof value === 'number' && Number.isFinite(value)) {
      result.attributes.push({ type: field.key, value: Math.round(value) });
      delete combatStats[field.key];
    } else if (field.type === 'rule_refs' && field.category === FEAT_CATEGORY && Array.isArray(value)) {
      const kept: unknown[] = [];
      for (const ref of value) {
        if (isRecord(ref) && typeof ref['ruleId'] === 'string' && ref['ruleId'] && typeof ref['name'] === 'string') {
          result.featRefs.push({ field: field.key, rule_id: ref['ruleId'], name: ref['name'] });
        } else if (isRecord(ref) && typeof ref['name'] === 'string' && ref['name'].trim()) {
          // A name the GM typed without a rule: link it if a rule has that name by now.
          const name = ref['name'].trim();
          result.ruleNames.push({ field: field.key, categories: [FEAT_CATEGORY], entry: name, name, value: null, fallback: ref });
        } else {
          kept.push(ref);
        }
      }
      if (kept.length) combatStats[field.key] = kept;
      else delete combatStats[field.key];
    } else if (field.type === 'tags' && field.categories?.length && Array.isArray(value)) {
      const kept: unknown[] = [];
      for (const entry of value) {
        if (typeof entry === 'string' && entry.trim()) {
          result.ruleNames.push({
            field: field.key, categories: [...field.categories], entry: entry.trim(), ...parseRuleEntry(entry), fallback: entry,
          });
        } else {
          kept.push(entry);
        }
      }
      if (kept.length) combatStats[field.key] = kept;
      else delete combatStats[field.key];
    } else if (field.type === 'markdown' && options.markdownAsInfo && typeof value === 'string' && value.trim()) {
      result.infos.push({ label: field.label ?? field.key, text: value });
      delete combatStats[field.key];
    }
  }
  return result;
}
