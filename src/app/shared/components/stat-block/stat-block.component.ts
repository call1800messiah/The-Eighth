import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { EnemySchema, FieldDef, Stats, isRecord } from '@the-eighth/stat-blocks';

import type { LookupRef } from '../../../core/models/lookup';

interface Cell {
  field: FieldDef;
  text: string;
  differs: boolean;
  /** "Basiswert: 30", where a variant changes it. */
  hint: string | null;
}

/** One entry of a list; a linked rule opens in the panel. */
interface ListItem {
  text: string;
  rule: LookupRef | null;
}

interface StatEntry {
  label: string;
  text: string;
}

interface Table {
  field: FieldDef;
  columns: FieldDef[];
  rows: { id: string; cells: Cell[]; differs: boolean }[];
}

/** Shown as a footer line ("Quelle: UdS 146"), not among the values. */
export const SOURCE_KEY = 'source';

interface Section {
  field: FieldDef;
  kind: 'list' | 'markdown' | 'text';
  text: string;
  items: ListItem[];
  differs: boolean;
  hint: string | null;
}

/**
 * A stat block as on a printed stat sheet: the short values in one compact
 * grid, then attacks as a table, then lists and Markdown. Values a variant
 * changes from its base carry a gold dot, with the base's value as tooltip;
 * keys the schema does not know are listed under "Sonstiges".
 */
@Component({
  selector: 'app-stat-block',
  templateUrl: './stat-block.component.html',
  styleUrls: ['./stat-block.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class StatBlockComponent implements OnChanges {
  @Input() schema: EnemySchema;
  @Input() stats: Stats;
  @Input() baseStats?: Stats;
  /** Paths from diffStats(): `lep`, `attacks[klaue].at`, `attacks[dampf]`. */
  @Input() differs: string[] = [];
  /** Off where the page already names the section. */
  @Input() headings = true;

  values: Cell[] = [];
  tables: Table[] = [];
  sections: Section[] = [];
  other: StatEntry[] = [];
  removed: StatEntry[] = [];
  source: { label: string; text: string; differs: boolean; hint: string | null } | null = null;

  /** Nothing filled in yet, e.g. an invented enemy with only a name. */
  get isEmpty(): boolean {
    return !this.values.length && !this.tables.length && !this.sections.length && !this.other.length && !this.removed.length && !this.source;
  }

  ngOnChanges(): void {
    const stats = this.stats ?? {};
    const differs = new Set(this.differs ?? []);
    const fields = this.schema?.fields ?? [];
    this.values = [];
    this.tables = [];
    this.sections = [];
    this.source = null;
    this.removed = removedEntries(fields, this.baseStats ?? {}, stats);
    this.other = unknownEntries(fields, stats);

    for (const field of fields) {
      const value = stats[field.key];
      if (value === undefined || value === null) continue;
      const changed = differs.has(field.key);
      const base = this.baseStats?.[field.key];
      const hint = changed ? baseHint(Array.isArray(base) ? listText(base) : base) : null;
      if (field.key === SOURCE_KEY && typeof value === 'string') {
        this.source = { label: field.label ?? field.key, text: value, differs: changed, hint };
        continue;
      }
      switch (field.type) {
        case 'number':
        case 'dice':
        case 'text':
        case 'enum':
          this.values.push({ field, text: String(value), differs: changed, hint });
          break;
        case 'tags':
        case 'rule_refs':
          if (Array.isArray(value) && value.length) {
            this.sections.push({ field, kind: 'list', text: listText(value), items: listItems(value), differs: changed, hint });
          }
          break;
        case 'markdown':
          this.sections.push({ field, kind: 'markdown', text: String(value), items: [], differs: changed, hint });
          break;
        case 'group':
          if (field.repeat && Array.isArray(value) && value.length) {
            this.tables.push(this.table(field, value, differs));
          } else if (isRecord(value)) {
            const inner = (field.fields ?? []).filter((f) => value[f.key] != null);
            this.sections.push({
              field,
              kind: 'text',
              text: inner.map((f) => `${f.label ?? f.key} ${value[f.key]}`).join(', '),
              items: [],
              hint: null,
              differs: [...differs].some((path) => path.startsWith(field.key + '.')),
            });
          }
          break;
      }
    }

  }


  private table(field: FieldDef, items: unknown[], differs: Set<string>): Table {
    const records = items.filter(isRecord);
    for (const { id, name, _remove, ...rest } of records) {
      const prefix = `${field.label ?? field.key} › ${name || id} › `;
      this.other.push(...unknownEntries(field.fields ?? [], { ...rest, name }, prefix));
    }
    const before = this.baseStats?.[field.key];
    const baseItems = new Map((Array.isArray(before) ? before : []).filter(isRecord).map((item) => [item['id'], item]));
    // Only the columns some item fills, so an all-empty PA column disappears.
    const columns = (field.fields ?? []).filter((column) => records.some((item) => item[column.key] != null && item[column.key] !== ''));
    return {
      field,
      columns,
      rows: records.map((item) => {
        const path = `${field.key}[${item['id']}]`;
        return {
          id: String(item['id']),
          differs: differs.has(path),
          cells: columns.map((column) => ({
            field: column,
            text: item[column.key] == null ? '' : String(item[column.key]),
            differs: differs.has(`${path}.${column.key}`),
            hint: differs.has(`${path}.${column.key}`) ? baseHint(baseItems.get(item['id'])?.[column.key]) : null,
          })),
        };
      }),
    };
  }
}

function baseHint(value: unknown): string {
  return `Basiswert: ${value === undefined || value === null || value === '' ? 'keiner' : valueText(value)}`;
}

function listItems(value: unknown[]): ListItem[] {
  return value
    .map((entry) => (isRecord(entry) ? { name: entry['name'], id: entry['ruleId'] } : { name: entry, id: null }))
    .filter((entry): entry is { name: string; id: unknown } => typeof entry.name === 'string' && !!entry.name)
    .map(({ name, id }) => ({ text: name, rule: typeof id === 'string' && id ? { type: 'rule', id, name } : null }));
}

function valueText(value: unknown): string {
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

function unknownEntries(fields: FieldDef[], stats: Stats, prefix = ''): StatEntry[] {
  const known = new Set(fields.map(field => field.key));
  return Object.keys(stats).sort()
    .filter(key => !known.has(key) && stats[key] != null)
    .map(key => ({ label: prefix + key, text: valueText(stats[key]) }));
}

/** Compare inherited values by field key and repeatable items by stable ID. */
function removedEntries(fields: FieldDef[], base: Stats, current: Stats, prefix = ''): StatEntry[] {
  const removed: StatEntry[] = [];
  for (const [key, before] of Object.entries(base)) {
    if (before == null) continue;
    const field = fields.find(f => f.key === key);
    const label = prefix + (field?.label ?? key);
    const after = current[key];
    if (field?.type === 'group' && field.repeat && Array.isArray(before)) {
      const remaining = new Map((Array.isArray(after) ? after : []).filter(isRecord).map(item => [item['id'], item]));
      for (const item of before.filter(isRecord)) {
        const { id, name, _remove, ...values } = item;
        const itemLabel = `${label} › ${name || id}`;
        const match = remaining.get(id);
        if (match) {
          removed.push(...removedEntries(field.fields ?? [], item, match, itemLabel + ' › '));
        } else {
          const details = Object.entries(values).filter(([, value]) => value != null).map(([columnKey, value]) => {
            const column = field.fields?.find(f => f.key === columnKey);
            return `${column?.label ?? columnKey}: ${valueText(value)}`;
          });
          removed.push({ label: itemLabel, text: details.join(' · ') });
        }
      }
    } else if (field?.type === 'group' && isRecord(before)) {
      removed.push(...removedEntries(field.fields ?? [], before, isRecord(after) ? after : {}, label + ' › '));
    } else if ((field?.type === 'tags' || field?.type === 'rule_refs') && Array.isArray(before)) {
      const identity = (entry: unknown) => isRecord(entry) ? entry['ruleId'] || entry['name'] : entry;
      const remaining = new Set((Array.isArray(after) ? after : []).map(identity));
      const missing = before.filter(entry => !remaining.has(identity(entry)));
      if (missing.length) removed.push({ label, text: listText(missing) });
    } else if (after == null) {
      removed.push({ label, text: valueText(before) });
    }
  }
  return removed;
}

function listText(value: unknown[]): string {
  return value
    .map((entry) => (isRecord(entry) ? entry['name'] : entry))
    .filter((entry) => typeof entry === 'string' && entry)
    .join(', ');
}
