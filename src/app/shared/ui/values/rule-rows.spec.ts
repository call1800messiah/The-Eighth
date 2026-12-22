import { checkValues, groupByCategory, matchesFilter, toPlainRow, toRuleRow } from './rule-rows';

describe('rule rows', () => {
  const attributes = [{ type: 'kl', current: 15, max: 15 }, { type: 'ff', current: 15, max: 15 }];

  it('makes a talent with three check attributes a check row', () => {
    expect(toRuleRow({ id: 'r1', name: 'Mechanik', value: 23, attributeOne: 'KL', attributeTwo: 'KL', attributeThree: 'FF' }))
      .toEqual({ id: 'r1', name: 'Mechanik', kind: 'check', check: 'KL|KL|FF', value: 23 });
  });

  it('makes a combat technique a technique row with its BE', () => {
    expect(toRuleRow({ id: 'r2', name: 'Dolche', value: 2, encumbrance: 'BE-1' }))
      .toEqual({ id: 'r2', name: 'Dolche', kind: 'technique', check: 'BE-1', value: 2 });
  });

  it('makes a liturgy without check attributes a plain row with its value as level', () => {
    expect(toRuleRow({ id: 'r3', name: 'Segen', value: 4 }))
      .toEqual({ id: 'r3', name: 'Segen', kind: 'plain', level: '4' });
  });

  it('makes advantages, feats and cantrips plain rows with level and details', () => {
    expect(toPlainRow({ id: 'a1', name: 'Kulturkunde', level: '2', details: 'Nequarianer' }))
      .toEqual({ id: 'a1', name: 'Kulturkunde', kind: 'plain', level: '2', details: 'Nequarianer' });
    expect(toPlainRow({ id: 'c1', name: 'Licht' })).toEqual({ id: 'c1', name: 'Licht', kind: 'plain' });
  });

  it('reads the check values from the attributes, whatever the case of the codes', () => {
    expect(checkValues({ attributeOne: 'KL', attributeTwo: 'kl', attributeThree: 'FF' }, attributes)).toEqual([15, 15, 15]);
    expect(checkValues({ attributeOne: 'KL', attributeTwo: 'KL', attributeThree: 'KK' }, attributes)).toBeNull();
  });

  it('groups by category, sorted, without a category last', () => {
    const groups = groupByCategory([
      { name: 'Singen', category: 'Körperliche Talente' },
      { name: 'Alchimie', category: 'Handwerkliche Talente' },
      { name: 'Seltsam' },
      { name: 'Athletik', category: 'Körperliche Talente' },
    ]);
    expect(groups.map(g => [g.category, g.items.map(i => i.name)])).toEqual([
      ['Handwerkliche Talente', ['Alchimie']],
      ['Körperliche Talente', ['Singen', 'Athletik']],
      ['Ohne Kategorie', ['Seltsam']],
    ]);
  });

  it('filters by name, ignoring case and accents', () => {
    expect(matchesFilter('Körperbeherrschung', 'korper')).toBeTrue();
    expect(matchesFilter('Körperbeherrschung', 'KÖRPER')).toBeTrue();
    expect(matchesFilter('Mechanik', 'korper')).toBeFalse();
    expect(matchesFilter('Mechanik', '  ')).toBeTrue();
  });
});
