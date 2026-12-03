import { EnemySchema, FieldDef, REMOVE, Stats } from './types.js';
import { isRecord } from './validate.js';

/**
 * A variant's resolved stat block: its base with the overrides applied.
 *
 * - Scalars are replaced; null removes the field.
 * - Repeatable groups (attacks) merge by item id: an override item changes the
 *   base item with that id field by field, `_remove: true` drops it, and an id
 *   the base does not have is appended.
 * - Tags and rule reference lists are replaced as a whole.
 * - A non-repeatable group merges field by field like the top level.
 * - Keys the schema does not know are replaced like scalars.
 *
 * Neither input is changed.
 */
export function mergeStats(schema: EnemySchema, base: Stats, overrides: Stats): Stats {
  return mergeRecord(schema.fields, base ?? {}, overrides ?? {});
}

function mergeRecord(fields: FieldDef[], base: Stats, overrides: Stats): Stats {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const out: Stats = structuredClone(base);
  for (const [key, value] of Object.entries(overrides)) {
    if (value === null) {
      delete out[key];
      continue;
    }
    if (value === undefined) continue;
    const field = byKey.get(key);
    if (field?.type === 'group' && field.repeat && Array.isArray(value)) {
      out[key] = mergeItems(field.fields ?? [], Array.isArray(out[key]) ? out[key] as unknown[] : [], value);
    } else if (field?.type === 'group' && !field.repeat && isRecord(value)) {
      out[key] = mergeRecord(field.fields ?? [], isRecord(out[key]) ? out[key] as Stats : {}, value);
    } else {
      out[key] = structuredClone(value);
    }
  }
  return out;
}

function mergeItems(fields: FieldDef[], base: unknown[], overrides: unknown[]): unknown[] {
  const items = [...base];
  for (const change of overrides) {
    if (!isRecord(change)) continue;
    const index = items.findIndex((item) => isRecord(item) && item['id'] === change['id']);
    if (change[REMOVE] === true) {
      if (index >= 0) items.splice(index, 1);
    } else if (index >= 0) {
      items[index] = mergeRecord(fields, items[index] as Stats, change);
    } else {
      const { [REMOVE]: _remove, ...item } = change;
      items.push(structuredClone(item));
    }
  }
  return items;
}

/**
 * Where a resolved variant differs from its base, for "differs from base"
 * marks: `lep`, `attacks[klaue].at` for a changed attack field, `attacks[dampf]`
 * for an added or removed attack. Sorted.
 */
export function diffStats(schema: EnemySchema, base: Stats, resolved: Stats): string[] {
  const paths: string[] = [];
  diffRecord(schema.fields, base ?? {}, resolved ?? {}, '', paths);
  return paths.sort();
}

function diffRecord(fields: FieldDef[], base: Stats, resolved: Stats, prefix: string, paths: string[]): void {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const keys = new Set([...Object.keys(base), ...Object.keys(resolved)]);
  for (const key of keys) {
    const field = byKey.get(key);
    const a = base[key];
    const b = resolved[key];
    if (field?.type === 'group' && field.repeat && Array.isArray(a) && Array.isArray(b)) {
      diffItems(field.fields ?? [], a, b, prefix + key, paths);
    } else if (field?.type === 'group' && !field.repeat && isRecord(a) && isRecord(b)) {
      diffRecord(field.fields ?? [], a, b, prefix + key + '.', paths);
    } else if (!sameValue(a, b)) {
      paths.push(prefix + key);
    }
  }
}

function diffItems(fields: FieldDef[], base: unknown[], resolved: unknown[], path: string, paths: string[]): void {
  const id = (item: unknown) => (isRecord(item) ? String(item['id']) : '');
  const before = new Map(base.map((item) => [id(item), item]));
  const after = new Map(resolved.map((item) => [id(item), item]));
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const a = before.get(key);
    const b = after.get(key);
    if (!isRecord(a) || !isRecord(b)) {
      paths.push(`${path}[${key}]`);
    } else {
      diffRecord(fields, a, b, `${path}[${key}].`, paths);
    }
  }
}

function sameValue(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The overrides that turn `base` into `edited`: the inverse of mergeStats, so
 * `mergeStats(schema, base, overridesFrom(schema, base, edited))` equals
 * `edited`. Lets a variant be edited as a whole stat block and stored as only
 * what differs. Attacks the variant adds come after the inherited ones; a
 * different order of inherited attacks is not kept.
 */
export function overridesFrom(schema: EnemySchema, base: Stats, edited: Stats): Stats {
  return overrideRecord(schema.fields, base ?? {}, edited ?? {});
}

function overrideRecord(fields: FieldDef[], base: Stats, edited: Stats): Stats {
  const byKey = new Map(fields.map((f) => [f.key, f]));
  const out: Stats = {};
  for (const key of new Set([...Object.keys(base), ...Object.keys(edited)])) {
    const a = base[key];
    const b = edited[key];
    if (b === undefined || b === null) {
      if (a !== undefined && a !== null) out[key] = null;
      continue;
    }
    const field = byKey.get(key);
    if (field?.type === 'group' && field.repeat && Array.isArray(a) && Array.isArray(b)) {
      const items = overrideItems(field.fields ?? [], a, b);
      if (items.length) out[key] = items;
    } else if (field?.type === 'group' && !field.repeat && isRecord(a) && isRecord(b)) {
      const nested = overrideRecord(field.fields ?? [], a, b);
      if (Object.keys(nested).length) out[key] = nested;
    } else if (!sameValue(a, b)) {
      out[key] = structuredClone(b);
    }
  }
  return out;
}

function overrideItems(fields: FieldDef[], base: unknown[], edited: unknown[]): unknown[] {
  const id = (item: unknown) => (isRecord(item) ? item['id'] : undefined);
  const editedIds = new Set(edited.map(id));
  const out: unknown[] = [];
  for (const item of base) {
    if (!editedIds.has(id(item))) out.push({ id: id(item), [REMOVE]: true });
  }
  for (const item of edited) {
    if (!isRecord(item)) continue;
    const original = base.find((candidate) => id(candidate) === item['id']);
    if (!isRecord(original)) {
      out.push(structuredClone(item));
      continue;
    }
    const { id: _id, ...changes } = overrideRecord(fields, original, item);
    if (Object.keys(changes).length) out.push({ id: item['id'], ...changes });
  }
  return out;
}
