import { countTokens, isSimilar, matchTokens, nearDuplicate, splitTokens } from './tokens';

describe('tokens', () => {
  it('splits only fields that hold several values', () => {
    expect(splitTokens(' Form, Elementar (Erz) ,,Form', true)).toEqual(['Form', 'Elementar (Erz)']);
    expect(splitTokens('Allgemein, nur für Hochgeweihte', false)).toEqual(['Allgemein, nur für Hochgeweihte']);
    expect(splitTokens(null, true)).toEqual([]);
  });

  it('counts the values in use, most used first', () => {
    expect(countTokens(['Form, Kraft', 'Kraft', '', undefined, 'Einfluss'], true)).toEqual([
      { value: 'Kraft', count: 2 }, { value: 'Einfluss', count: 1 }, { value: 'Form', count: 1 },
    ]);
  });

  it('finds case, plural, punctuation and one letter off alike', () => {
    for (const [a, b] of [
      ['Wissenstalent', 'Wissenstalente'], ['Kampfsonderfertigkeiten', 'Kampfsonderfertigkeit'], ['form', 'Form'],
      ['Natur-Talente', 'Naturtalente'], ['Ilusion', 'Illusion'], ['Illusiom', 'Illusion'], ['Einflüss', 'Einfluss'],
    ]) expect(isSimilar(a, b)).withContext(`${a} / ${b}`).toBeTrue();
    for (const [a, b] of [
      ['Kampf', 'Kraft'], ['Kampf', 'Kampftechniken'], ['Elementar (Eis)', 'Elementar (Erz)'], ['Grad 1', 'Grad 2'], ['Eis', 'Ein'],
    ]) expect(isSimilar(a, b)).withContext(`${a} / ${b}`).toBeFalse();
  });

  it('flags only the rarer of two near-duplicates', () => {
    const values = [{ value: 'Eigenschaft', count: 7 }, { value: 'Eigenschaften', count: 1 }];
    expect(nearDuplicate('Eigenschaften', values)).toBe('Eigenschaft');
    expect(nearDuplicate('Eigenschaft', values)).toBeNull();
    expect(nearDuplicate('Einfluss', values)).toBeNull();
  });

  it('offers an almost identical value even when it does not contain the text', () => {
    const values = [{ value: 'Sprache / Schrift', count: 9 }, { value: 'Handwerkstalent', count: 2 }];
    expect(matchTokens('Handwerkstalente', values).map(v => v.value)).toEqual(['Handwerkstalent']);
    expect(matchTokens('schr', values).map(v => v.value)).toEqual(['Sprache / Schrift']);
    expect(matchTokens('', values)).toEqual(values);
  });

  it('offers the value typed out in full before a more common longer one', () => {
    const values = [{ value: 'Eigenschaften', count: 7 }, { value: 'eigenschaft', count: 2 }, { value: 'Eigenschaft', count: 1 }];
    expect(matchTokens('Eigenschaft ', values).map(v => v.value)).toEqual(['Eigenschaft', 'eigenschaft', 'Eigenschaften']);
  });
});
