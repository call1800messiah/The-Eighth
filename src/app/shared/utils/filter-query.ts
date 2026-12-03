/**
 * The query language of the list filters (issue #50).
 *
 * - Words separated by whitespace must all match (AND).
 * - `|`, `OR` or `ODER` start an alternative; AND binds tighter, so
 *   `a b | c` is (a AND b) OR c. `AND` and `UND` are accepted and ignored.
 *   Only the upper-case keywords count: "oder" is an ordinary German word.
 * - `-word` excludes items containing the word.
 * - `"…"` keeps a phrase together; an unclosed quote runs to the end.
 *
 * A term matches when any one of an item's fields contains it, ignoring case.
 * Plain text without any of this behaves as before: each word is a term.
 */
export interface FilterTerm {
  text: string;
  negated: boolean;
}

/** Alternatives (OR) of groups of terms that must all match (AND). */
export type FilterQuery = FilterTerm[][];

const OR_WORDS = ['OR', 'ODER'];
const AND_WORDS = ['AND', 'UND'];

export function parseFilterQuery(text: string | null | undefined): FilterQuery {
  const source = text ?? '';
  const groups: FilterQuery = [[]];
  const isSpace = (char: string) => /\s/.test(char);
  let i = 0;

  while (i < source.length) {
    const char = source[i];
    if (isSpace(char)) {
      i++;
      continue;
    }
    if (char === '|') {
      groups.push([]);
      i++;
      continue;
    }

    const negated = char === '-' && i + 1 < source.length && !isSpace(source[i + 1]) && source[i + 1] !== '|';
    if (negated) {
      i++;
    }

    let term: string;
    if (source[i] === '"') {
      const close = source.indexOf('"', i + 1);
      const end = close === -1 ? source.length : close;
      term = source.slice(i + 1, end).trim();
      i = end + 1;
    } else {
      const start = i;
      while (i < source.length && !isSpace(source[i]) && source[i] !== '|') {
        i++;
      }
      term = source.slice(start, i);
      if (!negated && OR_WORDS.includes(term)) {
        groups.push([]);
        continue;
      }
      if ((!negated && AND_WORDS.includes(term)) || term === '-') {
        continue;
      }
    }

    if (term) {
      groups[groups.length - 1].push({ text: term.toLowerCase(), negated });
    }
  }

  return groups.filter((group) => group.length > 0);
}

/** Whether an item with these field values passes the query; an empty query passes everything. */
export function matchesFilterQuery(query: FilterQuery, fields: (string | null | undefined)[]): boolean {
  if (query.length === 0) {
    return true;
  }
  const haystack = fields
    .filter((field): field is string => typeof field === 'string')
    .map((field) => field.toLowerCase());
  return query.some((group) => group.every(
    (term) => haystack.some((field) => field.includes(term.text)) !== term.negated,
  ));
}
