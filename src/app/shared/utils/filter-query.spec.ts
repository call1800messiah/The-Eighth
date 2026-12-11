import { matchesFilterQuery, parseFilterQuery } from './filter-query';

describe('parseFilterQuery', () => {
  it('reads an empty or blank text as no terms', () => {
    expect(parseFilterQuery('')).toEqual([]);
    expect(parseFilterQuery('   ')).toEqual([]);
    expect(parseFilterQuery(null)).toEqual([]);
  });

  it('splits on whitespace into one AND group, lower-cased', () => {
    expect(parseFilterQuery('Elf  Adel')).toEqual([[
      { text: 'elf', negated: false },
      { text: 'adel', negated: false },
    ]]);
  });

  it('starts a new group at |, OR and ODER', () => {
    expect(parseFilterQuery('elf | zwerg OR ork ODER mensch')).toEqual([
      [{ text: 'elf', negated: false }],
      [{ text: 'zwerg', negated: false }],
      [{ text: 'ork', negated: false }],
      [{ text: 'mensch', negated: false }],
    ]);
  });

  it('splits on | without surrounding spaces', () => {
    expect(parseFilterQuery('elf|zwerg')).toEqual([
      [{ text: 'elf', negated: false }],
      [{ text: 'zwerg', negated: false }],
    ]);
  });

  it('treats lower-case or/oder as ordinary words', () => {
    expect(parseFilterQuery('oder')).toEqual([[{ text: 'oder', negated: false }]]);
  });

  it('ignores AND and UND, which are implied', () => {
    expect(parseFilterQuery('elf UND adel AND tot')).toEqual([[
      { text: 'elf', negated: false },
      { text: 'adel', negated: false },
      { text: 'tot', negated: false },
    ]]);
  });

  it('marks a leading minus as negated', () => {
    expect(parseFilterQuery('elf -tot')).toEqual([[
      { text: 'elf', negated: false },
      { text: 'tot', negated: true },
    ]]);
  });

  it('keeps a minus inside a word as part of it', () => {
    expect(parseFilterQuery('halb-elf')).toEqual([[{ text: 'halb-elf', negated: false }]]);
  });

  it('ignores a lone minus', () => {
    expect(parseFilterQuery('elf -')).toEqual([[{ text: 'elf', negated: false }]]);
  });

  it('keeps a quoted phrase together, negated or not', () => {
    expect(parseFilterQuery('"Alte Garde" -"rote hand"')).toEqual([[
      { text: 'alte garde', negated: false },
      { text: 'rote hand', negated: true },
    ]]);
  });

  it('keeps | and OR inside quotes literal', () => {
    expect(parseFilterQuery('"a | b OR c"')).toEqual([[{ text: 'a | b or c', negated: false }]]);
  });

  it('runs an unclosed quote to the end of the text', () => {
    expect(parseFilterQuery('elf "alte gar')).toEqual([[
      { text: 'elf', negated: false },
      { text: 'alte gar', negated: false },
    ]]);
  });

  it('drops empty groups and empty quotes', () => {
    expect(parseFilterQuery('| elf || "" OR')).toEqual([[{ text: 'elf', negated: false }]]);
  });
});

describe('matchesFilterQuery', () => {
  const alrik = ['Alrik', 'Elf', 'Adel', null, undefined];
  const match = (text: string, fields: (string | null | undefined)[]) =>
    matchesFilterQuery(parseFilterQuery(text), fields);

  it('matches everything with an empty query', () => {
    expect(match('', alrik)).toBeTrue();
    expect(match('', [])).toBeTrue();
  });

  it('matches a term found in any field, ignoring case', () => {
    expect(match('ADE', alrik)).toBeTrue();
    expect(match('zwerg', alrik)).toBeFalse();
  });

  it('needs every term of a group, each in any field', () => {
    expect(match('elf adel', alrik)).toBeTrue();
    expect(match('elf zwerg', alrik)).toBeFalse();
  });

  it('matches when any group matches', () => {
    expect(match('zwerg | adel', alrik)).toBeTrue();
    expect(match('zwerg | ork', alrik)).toBeFalse();
  });

  it('binds AND tighter than OR', () => {
    expect(match('zwerg adel | alrik', alrik)).toBeTrue();
    expect(match('zwerg adel | ork', alrik)).toBeFalse();
  });

  it('rejects an item containing a negated term in any field', () => {
    expect(match('elf -adel', alrik)).toBeFalse();
    expect(match('elf -tot', alrik)).toBeTrue();
  });

  it('matches a group of only negated terms when none is found', () => {
    expect(match('-tot', alrik)).toBeTrue();
    expect(match('-alr', alrik)).toBeFalse();
  });

  it('matches a phrase only as a whole', () => {
    expect(match('"alte garde"', ['Die Alte Garde'])).toBeTrue();
    expect(match('"alte garde"', ['Alte', 'Garde'])).toBeFalse();
  });
});
