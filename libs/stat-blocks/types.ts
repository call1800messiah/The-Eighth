// Stat block schemas: which fields an enemy of a game system has.
//
// Framework-free: no Angular, RxJS, Supabase, Node or DOM imports, and
// relative imports with `.js` extensions, so the MCP server can compile a copy
// under NodeNext + strict (see mcp/scripts/sync-calendar.mjs).

export type FieldType =
  | 'number'    // a single value: LE, RS, MR
  | 'dice'      // a dice expression, W or d: INI 16+1W6, TP 1W6+3
  | 'text'      // short free text: GS 4/5/20, size class
  | 'enum'      // one of `values`: melee / ranged
  | 'tags'      // list of short strings: vulnerabilities
  | 'rule_refs' // references into `rules` of `category`, with a free-text fallback
  | 'markdown'  // editor field with mentions: special rules
  | 'group';    // sub-record with `fields`; a list of them, each with an `id`, if `repeat`

export interface FieldDef {
  key: string;
  label?: string;
  type: FieldType;
  /**
   * Ignored: every field may be left empty, so a GM can sketch an enemy
   * without a source or full stats. Kept so schemas that set it still parse.
   */
  optional?: boolean;
  /** enum: the choices. */
  values?: string[];
  /** rule_refs: the rule category (feat, spell, ...). */
  category?: string;
  /**
   * tags: rule categories (skill, advantage, ...) whose names the entries are
   * matched against when an NPC is created from the enemy. "Schwimmen 6"
   * becomes the rule "Schwimmen" with the value 6; entries without a
   * matching rule stay in the NPC's combat stats.
   */
  categories?: string[];
  /** group: a list of sub-records instead of one. */
  repeat?: boolean;
  /** group: the sub-record's fields. */
  fields?: FieldDef[];
}

export interface EnemySchema {
  fields: FieldDef[];
}

/** One entry of a rule_refs field: a rule by id, or just a name when the rule is not in the app. */
export interface RuleRef {
  ruleId?: string;
  name: string;
}

/** A stat block, or a variant's overrides of one. Keys are the schema's field keys. */
export type Stats = Record<string, unknown>;

/** Marks a repeatable group item that a variant removes from its base. */
export const REMOVE = '_remove';

export interface FieldError {
  /** `lep`, `attacks[1].tp`, `feats[0].name`; empty for the stat block as a whole. */
  path: string;
  message: string;
}

export interface ValidationResult {
  errors: FieldError[];
  /** Paths of keys the schema does not know. Kept, shown as "other". */
  unknown: string[];
}
