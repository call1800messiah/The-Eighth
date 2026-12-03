import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { EnemySchema, FieldDef, Stats, isRecord } from '@the-eighth/stat-blocks';

interface Cell {
  field: FieldDef;
  text: string;
  differs: boolean;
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
  differs: boolean;
}

/**
 * A stat block as on a printed stat sheet: the short values in one compact
 * grid, then attacks as a table, then lists and Markdown. Values a variant
 * changes from its base are highlighted; keys the schema does not know are
 * listed under "Sonstiges".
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
  /** Paths from diffStats(): `lep`, `attacks[klaue].at`, `attacks[dampf]`. */
  @Input() differs: string[] = [];

  values: Cell[] = [];
  tables: Table[] = [];
  sections: Section[] = [];
  other: { key: string; text: string }[] = [];
  source: { label: string; text: string; differs: boolean } | null = null;

  /** Nothing filled in yet, e.g. an invented enemy with only a name. */
  get isEmpty(): boolean {
    return !this.values.length && !this.tables.length && !this.sections.length && !this.other.length && !this.source;
  }

  ngOnChanges(): void {
    const stats = this.stats ?? {};
    const differs = new Set(this.differs ?? []);
    const fields = this.schema?.fields ?? [];
    this.values = [];
    this.tables = [];
    this.sections = [];
    this.source = null;

    for (const field of fields) {
      const value = stats[field.key];
      if (value === undefined || value === null) continue;
      const changed = differs.has(field.key);
      if (field.key === SOURCE_KEY && typeof value === 'string') {
        this.source = { label: field.label ?? field.key, text: value, differs: changed };
        continue;
      }
      switch (field.type) {
        case 'number':
        case 'dice':
        case 'text':
        case 'enum':
          this.values.push({ field, text: String(value), differs: changed });
          break;
        case 'tags':
        case 'rule_refs':
          if (Array.isArray(value) && value.length) {
            this.sections.push({ field, kind: 'list', text: listText(value), differs: changed });
          }
          break;
        case 'markdown':
          this.sections.push({ field, kind: 'markdown', text: String(value), differs: changed });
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
              differs: [...differs].some((path) => path.startsWith(field.key + '.')),
            });
          }
          break;
      }
    }

    const known = new Set(fields.map((f) => f.key));
    this.other = Object.keys(stats)
      .filter((key) => !known.has(key) && stats[key] != null)
      .sort()
      .map((key) => ({ key, text: typeof stats[key] === 'object' ? JSON.stringify(stats[key]) : String(stats[key]) }));
  }


  private table(field: FieldDef, items: unknown[], differs: Set<string>): Table {
    const records = items.filter(isRecord);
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
          })),
        };
      }),
    };
  }
}

function listText(value: unknown[]): string {
  return value
    .map((entry) => (isRecord(entry) ? entry['name'] : entry))
    .filter((entry) => typeof entry === 'string' && entry)
    .join(', ');
}
