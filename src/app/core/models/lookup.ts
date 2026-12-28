import { MentionEntityType, MentionRoute, mentionRoute } from '../../shared/markdown/mentions';

/** What Suche finds and opens in the panel. */
export type LookupType = MentionEntityType | 'rule';

export interface LookupRef {
  type: LookupType;
  id: string;
  /** The name when it was opened; the panel shows the current one if it knows it. */
  name: string;
}

/** Also the order of the types in lists. */
export const LOOKUP_TYPES: readonly LookupType[] = ['person', 'place', 'quest', 'note', 'enemy', 'rule'];

export const LOOKUP_LABELS: Record<LookupType, { one: string; many: string }> = {
  person: { one: 'Person', many: 'Personen' },
  place: { one: 'Ort', many: 'Orte' },
  quest: { one: 'Abenteuer', many: 'Abenteuer' },
  note: { one: 'Notiz', many: 'Notizen' },
  enemy: { one: 'Gegner', many: 'Gegner' },
  rule: { one: 'Regel', many: 'Regeln' },
};

export function lookupKey(ref: Pick<LookupRef, 'type' | 'id'>): string {
  return `${ref.type}/${ref.id}`;
}

/** The page behind "Seite öffnen". */
export function lookupRoute(ref: Pick<LookupRef, 'type' | 'id'>): MentionRoute {
  return ref.type === 'rule'
    ? { path: '/rules', queryParams: { rule: ref.id } }
    : mentionRoute(ref.type, ref.id);
}

export function lookupUrl(ref: Pick<LookupRef, 'type' | 'id'>): string {
  const { path, queryParams } = lookupRoute(ref);
  const query = new URLSearchParams(queryParams ?? {}).toString();
  return query ? `${path}?${query}` : path;
}
