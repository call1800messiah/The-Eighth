import { FilterQuery, matchesFilterQuery, parseFilterQuery } from '../../shared/utils/filter-query';
import { markdownToPlainText } from '../../shared/markdown/mentions';
import { LOOKUP_TYPES, LookupRef, LookupType } from '../models/lookup';

/** Something Suche can find, as the viewer may see it. */
export interface LookupItem extends LookupRef {
  /** One line under the name ("Alchemist", "Talent"). */
  detail?: string;
  /** Text that is searched after the names (a note's content, Markdown). */
  text?: string;
  imageUrl?: string;
}

export interface LookupHit {
  item: LookupItem;
  /** What stands under the name: the matching part of a text, else the detail. */
  line: string;
  /** Position in the whole list, for the arrow keys. */
  index: number;
}

export interface LookupGroup {
  type: LookupType;
  hits: LookupHit[];
}

export interface TextPart {
  text: string;
  hit: boolean;
}

const SNIPPET_BEFORE = 30;
const SNIPPET_LENGTH = 110;

/** The words a query looks for, without the excluded ones. */
export function searchWords(query: FilterQuery): string[] {
  return [...new Set(query.flat().filter(term => !term.negated).map(term => term.text))];
}

/**
 * Hits grouped by type: names that start with the query, then names that
 * contain it, then texts. The type with the best hit comes first, so the
 * preselected first hit is the most likely one. Same query language as the
 * list filters.
 */
export function searchLookup(items: LookupItem[], text: string): LookupGroup[] {
  const query = parseFilterQuery(text);
  if (!query.length) return [];
  const needle = text.trim().toLowerCase();
  const words = searchWords(query);
  const byType = new Map<LookupType, { item: LookupItem; rank: number }[]>();
  for (const item of items) {
    if (!matchesFilterQuery(query, [item.name, item.detail, item.text])) continue;
    const rank = item.name.toLowerCase().startsWith(needle) ? 0 : matchesFilterQuery(query, [item.name]) ? 1 : 2;
    byType.set(item.type, [...(byType.get(item.type) ?? []), { item, rank }]);
  }
  const groups = [...byType].map(([type, found]) => ({
    type,
    found: found.sort((a, b) => a.rank - b.rank || a.item.name.localeCompare(b.item.name, 'de')),
  })).sort((a, b) => a.found[0].rank - b.found[0].rank
    || LOOKUP_TYPES.indexOf(a.type) - LOOKUP_TYPES.indexOf(b.type));
  let index = 0;
  return groups.map(({ type, found }) => ({
    type,
    hits: found.map(({ item, rank }) => ({ item, line: rank === 2 ? lineOf(item, words) : item.detail ?? '', index: index++ })),
  }));
}

/** One type of the result, renumbered. */
export function onlyType(groups: LookupGroup[], type: LookupType | null): LookupGroup[] {
  return type === null ? groups : groups.filter(group => group.type === type)
    .map(group => ({ ...group, hits: group.hits.map((hit, index) => ({ ...hit, index })) }));
}

/** Splits a text at the searched words, for marking them. */
export function markWords(text: string, words: string[]): TextPart[] {
  if (!text || !words.length) return text ? [{ text, hit: false }] : [];
  const pattern = words.map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
  // With one capture group, split() puts the matches at the odd positions.
  return text.split(new RegExp(`(${pattern})`, 'gi'))
    .map((part, index) => ({ text: part, hit: index % 2 === 1 }))
    .filter(part => part.text);
}

function lineOf(item: LookupItem, words: string[]): string {
  const detail = item.detail ?? '';
  if (!item.text || words.some(word => detail.toLowerCase().includes(word))) return detail;
  const plain = markdownToPlainText(item.text).replace(/\s+/g, ' ').trim();
  const lower = plain.toLowerCase();
  const at = Math.min(...words.map(word => lower.indexOf(word)).filter(found => found >= 0));
  if (!Number.isFinite(at)) return detail;
  const start = Math.max(0, at - SNIPPET_BEFORE);
  const end = start + SNIPPET_LENGTH;
  return `${start ? '… ' : ''}${plain.slice(start, end).trim()}${end < plain.length ? ' …' : ''}`;
}
