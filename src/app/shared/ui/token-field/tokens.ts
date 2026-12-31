export interface TokenSuggestion {
  value: string;
  /** How often it is in use. */
  count: number;
}

/** Same letters and digits, whatever the case, accents, spaces and punctuation. */
export const fold = (text: string): string =>
  text.toLocaleLowerCase('de').normalize('NFD').replace(/[^\p{L}\p{N}]/gu, '');

/** "Form, Heilung" → two tokens; a single-valued field keeps its commas. */
export function splitTokens(text: string | null | undefined, multiple: boolean): string[] {
  const parts = (multiple ? (text ?? '').split(',') : [text ?? '']).map(part => part.trim()).filter(Boolean);
  return parts.filter((part, index) => parts.indexOf(part) === index);
}

/** The values in use with their counts, most used first. */
export function countTokens(texts: (string | null | undefined)[], multiple: boolean): TokenSuggestion[] {
  const counts = new Map<string, number>();
  for (const token of texts.flatMap(text => splitTokens(text, multiple))) {
    counts.set(token, (counts.get(token) ?? 0) + 1);
  }
  return [...counts].map(([value, count]) => ({ value, count }))
    .sort((a, b) => b.count - a.count || a.value.localeCompare(b.value, 'de'));
}

const PLURAL = /^(e|n|en|er|s)$/;

/** Written almost alike: only case or punctuation, a plural ending, or one letter differs. */
export function isSimilar(a: string, b: string): boolean {
  const [short, long] = [fold(a), fold(b)].sort((x, y) => x.length - y.length);
  if (short === long) return true;
  // "Grad 1" and "Grad 2" are meant to differ, and short words have too little to go by.
  if (short.length < 4 || short.replace(/\D/g, '') !== long.replace(/\D/g, '')) return false;
  if (long.startsWith(short) && PLURAL.test(long.slice(short.length))) return true;
  if (long.length - short.length > 1) return false;
  let start = 0;
  while (start < short.length && short[start] === long[start]) start++;
  const rest = short.length === long.length ? start + 1 : start;
  return short.slice(rest) === long.slice(start + 1);
}

/** The more common value this one is probably meant to be. `values`: most used first. */
export function nearDuplicate(value: string, values: TokenSuggestion[]): string | null {
  for (const other of values) {
    if (other.value === value) return null;
    if (isSimilar(value, other.value)) return other.value;
  }
  return null;
}

/** Values in which a word starts with the text, or that are written almost like it; the typed one itself comes first. */
export function matchTokens(text: string, values: TokenSuggestion[]): TokenSuggestion[] {
  const typed = fold(text);
  if (!typed) return values;
  const rank = (value: string) => value === text.trim() ? 0
    : fold(value) === typed ? 1
    : fold(value).startsWith(typed) ? 2
    : isSimilar(text, value) ? 3
    : value.split(/[^\p{L}\p{N}]+/u).some(word => word && fold(word).startsWith(typed)) ? 4 : 5;
  return values.map(value => ({ value, rank: rank(value.value) }))
    .filter(entry => entry.rank < 5)
    .sort((a, b) => a.rank - b.rank)
    .map(entry => entry.value);
}
