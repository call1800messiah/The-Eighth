import type { EnemySchema, FieldDef, Stats } from '@the-eighth/stat-blocks';

import { SOURCE_KEY } from '../shared/components/stat-block/stat-block.component';

/** A part of an enemy's stat block that is shown and edited on its own. */
export interface EnemySection {
  key: string;
  label: string;
  schema: EnemySchema;
}

const SHORT = new Set<FieldDef['type']>(['number', 'dice', 'text', 'enum']);

/**
 * Splits a schema by what its fields are: the main attributes, the other
 * short values, then every table, list and text on its own. The source comes
 * last.
 */
export function enemySections(schema: EnemySchema, mainAttributes: string[]): EnemySection[] {
  const main = new Set(mainAttributes);
  const short = schema.fields.filter(field => SHORT.has(field.type) && field.key !== SOURCE_KEY);
  const source = schema.fields.filter(field => field.key === SOURCE_KEY);
  const section = (key: string, label: string, fields: FieldDef[]): EnemySection => ({ key, label, schema: { ...schema, fields } });
  return [
    section('attributes', 'Eigenschaften', short.filter(field => main.has(field.key))),
    section('combat', 'Kampfwerte', short.filter(field => !main.has(field.key))),
    ...schema.fields.filter(field => !SHORT.has(field.type)).map(field => section(field.key, field.label ?? field.key, [field])),
    section(SOURCE_KEY, source[0]?.label ?? 'Quelle', source),
  ].filter(entry => entry.schema.fields.length);
}

/** The stats of the section's fields only, so the rest does not show as unknown. */
export function sectionStats(section: EnemySection, stats: Stats | undefined): Stats {
  return Object.fromEntries(section.schema.fields
    .filter(field => stats?.[field.key] != null)
    .map(field => [field.key, stats![field.key]]));
}

/** Values the schema does not know, e.g. from an older schema. */
export function unknownStats(schema: EnemySchema, stats: Stats): Stats {
  const known = new Set(schema.fields.map(field => field.key));
  return Object.fromEntries(Object.entries(stats).filter(([key, value]) => !known.has(key) && value != null));
}
