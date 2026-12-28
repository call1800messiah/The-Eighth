import { LookupItem, markWords, onlyType, searchLookup } from './lookup-search';

describe('searchLookup', () => {
  const items: LookupItem[] = [
    { type: 'person', id: 'p1', name: 'Tajura', detail: 'Nequanerin' },
    { type: 'person', id: 'p2', name: 'Alte Nequa' },
    { type: 'place', id: 'l1', name: 'Nequaria' },
    { type: 'note', id: 'n1', name: 'Plan', text: `${'Vorher '.repeat(10)}reisen sie nach **Nequaria** und bleiben dort.` },
    { type: 'rule', id: 'r1', name: 'Schwimmen' },
  ];
  const ids = (text: string) => searchLookup(items, text).map(group => [group.type, ...group.hits.map(hit => hit.item.id)]);

  it('finds nothing without a query', () => {
    expect(searchLookup(items, '  ')).toEqual([]);
  });

  it('puts the type with the best hit first, names before texts', () => {
    expect(ids('nequ')).toEqual([['place', 'l1'], ['person', 'p2', 'p1'], ['note', 'n1']]);
  });

  it('numbers the hits through all groups, and again for one type', () => {
    const groups = searchLookup(items, 'nequ');
    expect(groups.flatMap(group => group.hits.map(hit => hit.index))).toEqual([0, 1, 2, 3]);
    expect(onlyType(groups, 'note')[0].hits[0].index).toBe(0);
    expect(onlyType(groups, null)).toBe(groups);
  });

  it('shows the matching part of a text, without its Markdown', () => {
    const note = searchLookup(items, 'nequaria').find(group => group.type === 'note')!.hits[0];
    expect(note.line).toContain('… ');
    expect(note.line).toContain('nach Nequaria und');
  });

  it('understands the filter query language', () => {
    expect(ids('nequ -alte')).toEqual([['place', 'l1'], ['person', 'p1'], ['note', 'n1']]);
  });
});

describe('markWords', () => {
  it('splits at the words, ignoring case and special characters', () => {
    expect(markWords('Nequaria (alt)', ['nequ', '(alt'])).toEqual([
      { text: 'Nequ', hit: true }, { text: 'aria ', hit: false }, { text: '(alt', hit: true }, { text: ')', hit: false },
    ]);
    expect(markWords('x', [])).toEqual([{ text: 'x', hit: false }]);
  });
});
