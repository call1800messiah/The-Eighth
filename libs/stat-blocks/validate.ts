import { isDice } from './dice.js';
import { EnemySchema, FieldDef, FieldError, FieldType, REMOVE, Stats, ValidationResult } from './types.js';

const TYPES: FieldType[] = ['number', 'dice', 'text', 'enum', 'tags', 'rule_refs', 'markdown', 'group'];

export interface ValidateOptions {
  /**
   * For a variant's overrides: null removes a value, and a repeatable group
   * item needs only its id (or `_remove: true`).
   */
  partial?: boolean;
}

/**
 * Checks a stat block against its schema. No field is required: only the
 * values that are there are checked. Lenient about schema changes: a key the
 * schema does not know is kept and reported in `unknown`, not as an error.
 */
export function validateStats(schema: EnemySchema, stats: Stats, options: ValidateOptions = {}): ValidationResult {
  const result: ValidationResult = { errors: [], unknown: [] };
  if (!isRecord(stats)) {
    result.errors.push({ path: '', message: 'must be an object' });
    return result;
  }
  checkRecord(schema.fields, stats, '', !!options.partial, result);
  result.errors.sort(byPath(schema.fields));
  result.unknown.sort();
  return result;
}

function checkRecord(fields: FieldDef[], record: Stats, prefix: string, partial: boolean, result: ValidationResult): void {
  const known = new Set(fields.map((f) => f.key));
  for (const key of Object.keys(record)) {
    if (!known.has(key)) result.unknown.push(prefix + key);
  }
  for (const field of fields) {
    const path = prefix + field.key;
    const value = record[field.key];
    if (value === undefined || value === null) continue;
    checkValue(field, value, path, partial, result);
  }
}

function checkValue(field: FieldDef, value: unknown, path: string, partial: boolean, result: ValidationResult): void {
  const fail = (message: string, at = path): void => { result.errors.push({ path: at, message }); };

  switch (field.type) {
    case 'number':
      if (typeof value !== 'number' || !Number.isFinite(value)) fail('must be a number');
      return;
    case 'dice':
      if (!isDice(value)) fail('must be a dice expression such as 1W6+3');
      return;
    case 'text':
    case 'markdown':
      if (typeof value !== 'string') fail('must be text');
      return;
    case 'enum':
      if (typeof value !== 'string' || !(field.values ?? []).includes(value)) {
        fail(`must be one of ${(field.values ?? []).join(', ')}`);
      }
      return;
    case 'tags':
      if (!Array.isArray(value)) return fail('must be a list');
      value.forEach((tag, i) => {
        if (typeof tag !== 'string') fail('must be text', `${path}[${i}]`);
      });
      return;
    case 'rule_refs':
      if (!Array.isArray(value)) return fail('must be a list');
      value.forEach((ref, i) => {
        if (!isRecord(ref)) return fail('must be { ruleId?, name }', `${path}[${i}]`);
        if (typeof ref['name'] !== 'string' || !ref['name'].trim()) fail('is required', `${path}[${i}].name`);
        if (ref['ruleId'] !== undefined && typeof ref['ruleId'] !== 'string') fail('must be text', `${path}[${i}].ruleId`);
      });
      return;
    case 'group':
      return checkGroup(field, value, path, partial, result);
  }
}

function checkGroup(field: FieldDef, value: unknown, path: string, partial: boolean, result: ValidationResult): void {
  const fields = field.fields ?? [];
  if (!field.repeat) {
    if (!isRecord(value)) return void result.errors.push({ path, message: 'must be an object' });
    return checkRecord(fields, value, path + '.', partial, result);
  }

  if (!Array.isArray(value)) return void result.errors.push({ path, message: 'must be a list' });
  const seen = new Set<string>();
  value.forEach((item, i) => {
    const at = `${path}[${i}]`;
    if (!isRecord(item)) return void result.errors.push({ path: at, message: 'must be an object' });
    const id = item['id'];
    if (typeof id !== 'string' || !id || seen.has(id)) {
      result.errors.push({ path: `${at}.id`, message: typeof id === 'string' && id ? 'is not unique' : 'is required' });
    } else {
      seen.add(id);
    }
    if (partial && item[REMOVE] === true) return;
    const { id: _id, [REMOVE]: _remove, ...rest } = item;
    // In a variant, an item whose id is not in the base is a new one: the
    // full check then runs on the merged result, so partial is enough here.
    checkRecord(fields, rest, at + '.', partial, result);
  });
}

/** Problems with a schema itself, as `key: message`. Empty when it is usable. */
export function validateSchema(schema: EnemySchema): string[] {
  const problems: string[] = [];
  if (!isRecord(schema) || !Array.isArray(schema.fields)) return ['schema needs a fields list'];
  checkFields(schema.fields, '', problems);
  return problems;
}

function checkFields(fields: FieldDef[], prefix: string, problems: string[]): void {
  const keys = new Set<string>();
  for (const field of fields) {
    const key = prefix + (field?.key ?? '?');
    if (!field?.key || typeof field.key !== 'string') { problems.push(`${key}: needs a key`); continue; }
    if (keys.has(field.key)) { problems.push(`${key}: duplicate key`); continue; }
    keys.add(field.key);
    if (field.key === 'id' || field.key === REMOVE) problems.push(`${key}: reserved key`);
    if (!TYPES.includes(field.type)) { problems.push(`${key}: unknown type "${field.type}"`); continue; }
    if (field.type === 'enum' && !(field.values?.length)) problems.push(`${key}: enum needs values`);
    if (field.type === 'rule_refs' && !field.category) problems.push(`${key}: rule_refs needs a category`);
    if (field.categories !== undefined) {
      if (field.type !== 'tags') problems.push(`${key}: only tags take categories`);
      else if (!Array.isArray(field.categories) || !field.categories.length
        || field.categories.some((c) => typeof c !== 'string' || !c)) {
        problems.push(`${key}: categories must be a list of rule categories`);
      }
    }
    if (field.type === 'group') {
      if (!field.fields?.length) problems.push(`${key}: group needs fields`);
      else checkFields(field.fields, key + '.', problems);
    }
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Errors in schema order, so a form shows them top to bottom. */
function byPath(fields: FieldDef[]): (a: FieldError, b: FieldError) => number {
  const order = new Map(fields.map((f, i) => [f.key, i]));
  const rank = (path: string) => order.get(path.split(/[.[]/)[0]) ?? fields.length;
  return (a, b) => rank(a.path) - rank(b.path);
}
