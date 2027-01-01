/**
 * One-off cleanup of the rule data (#121): check attributes in capitals, and
 * near-duplicate categories and Merkmale merged. Pure logic; the CLI in
 * clean-rules.ts supplies the store.
 */
export interface RuleRow {
  id: string;
  name: string;
  /** The rule type: skill, spell, feat … */
  category: string;
  metadata: Record<string, unknown> | null;
}

export interface FieldChange {
  field: string;
  from: string;
  to: string;
}

export interface RuleStore {
  all(): Promise<RuleRow[]>;
  /** The metadata as stored now; null when the rule is gone. */
  read(id: string): Promise<Record<string, unknown> | null>;
  write(id: string, metadata: Record<string, unknown>): Promise<void>;
}

export interface CleanReport {
  changed: { rule: RuleRow; changes: FieldChange[] }[];
  failed: { rule: RuleRow; reason: string }[];
  /** "skill: Fernkampf (3)": what is in use afterwards, to spot what is still double. */
  categories: string[];
}

/** Per tenant and rule type: the value in use → what it becomes. */
export type Merges = Record<string, Record<string, string>>;

export const MERGES: Record<string, Merges> = {
  'the-eighth': {
    skill: {
      'Wissenstalent': 'Wissenstalente',
      'Handwerk Talent': 'Handwerkliche Talente',
      'Handwerkstalent': 'Handwerkliche Talente',
      'Handwerkstalente': 'Handwerkliche Talente',
      'Kampf': 'Kampftechniken',
      'Kampftalent': 'Kampftechniken',
    },
    feat: {
      'Allgemeine': 'Allgemeine Sonderfertigkeit',
      'Allgemeine Sonderfertigkeiten': 'Allgemeine Sonderfertigkeit',
      'Kampf': 'Kampfsonderfertigkeit',
      'Kampfsonderfertigkeiten': 'Kampfsonderfertigkeit',
      'Magie': 'Magische Sonderfertigkeit',
      'Magische Sonderfertigkeiten': 'Magische Sonderfertigkeit',
    },
    spell: {
      'Eigenschaften': 'Eigenschaft',
      'Beschwörung Dämonisch': 'Beschwörung, Dämonisch',
    },
  },
};

const ATTRIBUTES = ['attributeOne', 'attributeTwo', 'attributeThree'];
/** Their category holds several Merkmale, separated by commas. */
const WITH_TRAITS = ['spell', 'cantrip'];

const split = (text: string): string[] => text.split(',').map(part => part.trim()).filter(Boolean);

function cleanCategory(type: string, text: string, merges: Merges): string {
  const merge = (value: string) => merges[type]?.[value] ?? value;
  if (!WITH_TRAITS.includes(type)) return merge(text.trim());
  return [...new Set(split(text).flatMap(value => split(merge(value))))].join(', ');
}

/** What changes on one rule; empty when it is clean. */
export function cleanRule(type: string, metadata: Record<string, unknown> | null, merges: Merges): FieldChange[] {
  const changes: FieldChange[] = [];
  const check = (field: string, clean: (text: string) => string) => {
    const from = metadata?.[field];
    if (typeof from !== 'string') return;
    const to = clean(from);
    if (to !== from) changes.push({ field, from, to });
  };
  for (const field of ATTRIBUTES) check(field, text => text.trim().toUpperCase());
  check('category', text => cleanCategory(type, text, merges));
  return changes;
}

const applied = (metadata: Record<string, unknown> | null, changes: FieldChange[]): Record<string, unknown> =>
  ({ ...metadata, ...Object.fromEntries(changes.map(({ field, to }) => [field, to])) });

/** Writes only when `apply` is set. One failure never stops the run. */
export async function cleanAll(store: RuleStore, merges: Merges, apply: boolean): Promise<CleanReport> {
  const report: CleanReport = { changed: [], failed: [], categories: [] };
  const counts = new Map<string, number>();
  for (const rule of await store.all()) {
    let metadata = rule.metadata;
    let changes = cleanRule(rule.category, metadata, merges);
    if (changes.length && apply) {
      try {
        // Members edit rules any time: start from what is stored now.
        metadata = await store.read(rule.id);
        if (!metadata) throw new Error('the rule is gone');
        changes = cleanRule(rule.category, metadata, merges);
        if (changes.length) await store.write(rule.id, applied(metadata, changes));
      } catch (error) {
        report.failed.push({ rule, reason: (error as Error).message });
        changes = [];
      }
    }
    if (changes.length) report.changed.push({ rule, changes });
    const category = applied(metadata, changes)['category'];
    if (typeof category === 'string' && category) {
      for (const value of WITH_TRAITS.includes(rule.category) ? split(category) : [category]) {
        const key = `${rule.category}: ${value}`;
        counts.set(key, (counts.get(key) ?? 0) + 1);
      }
    }
  }
  report.categories = [...counts].sort(([a], [b]) => a.localeCompare(b, 'de')).map(([key, count]) => `${key} (${count})`);
  return report;
}
