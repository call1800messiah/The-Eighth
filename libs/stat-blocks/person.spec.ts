import { parseRuleEntry, splitForPerson } from './person';
import { dsa4 } from './testing/dsa4';

describe('stat-blocks splitForPerson', () => {
  const codes = ['lep', 'aup', 'asp', 'rs', 'mr', 'ini', 'gs'];
  const stats = {
    ini: '16+1W6',
    lep: 30,
    aup: 28.6,
    rs: 2,
    mr: 4,
    gs: '4/5/20',
    attacks: [{ id: 'a1', name: 'Dreizack', kind: 'nah', at: 12, tp: '1W6+4' }],
    feats: [{ ruleId: 'r-wucht', name: 'Wuchtschlag' }, { name: 'Unterwasserkampf' }],
    skills: ['Feuer'],
    special: 'Zieht Opfer unter Wasser.',
    source: 'UdS 146',
    gw: 12,
  };

  it('puts numbers with an attribute code into attributes, rounded', () => {
    expect(splitForPerson(dsa4, stats, codes).attributes).toEqual([
      { type: 'lep', value: 30 },
      { type: 'aup', value: 29 },
      { type: 'rs', value: 2 },
      { type: 'mr', value: 4 },
    ]);
  });

  it('keeps dice and text values in combat stats even when their key is an attribute code', () => {
    const { combatStats } = splitForPerson(dsa4, stats, codes);
    expect(combatStats['ini']).toBe('16+1W6');
    expect(combatStats['gs']).toBe('4/5/20');
  });

  it('links feats that point at a rule and sends name-only feats for matching', () => {
    const { featRefs, ruleNames, combatStats } = splitForPerson(dsa4, stats, codes);
    expect(featRefs).toEqual([{ field: 'feats', rule_id: 'r-wucht', name: 'Wuchtschlag' }]);
    expect(ruleNames).toContain({
      field: 'feats', categories: ['feat'], entry: 'Unterwasserkampf', name: 'Unterwasserkampf', value: null,
      fallback: { name: 'Unterwasserkampf' },
    });
    expect('feats' in combatStats).toBeFalse();
  });

  it('sends Talente and Vor-/Nachteile for matching, with the trailing number as value', () => {
    const { ruleNames, combatStats } = splitForPerson(dsa4, {
      skills: ['Schwimmen 6', ' Sinnenschärfe 7 '],
      traits: ['Angst vor Feuer 6', 'Blutrausch'],
      equipment: ['Dreizack'],
    }, codes);
    expect(ruleNames).toEqual([
      { field: 'traits', categories: ['advantage', 'disadvantage'], entry: 'Angst vor Feuer 6', name: 'Angst vor Feuer', value: 6, fallback: 'Angst vor Feuer 6' },
      { field: 'traits', categories: ['advantage', 'disadvantage'], entry: 'Blutrausch', name: 'Blutrausch', value: null, fallback: 'Blutrausch' },
      { field: 'skills', categories: ['skill'], entry: 'Schwimmen 6', name: 'Schwimmen', value: 6, fallback: 'Schwimmen 6' },
      { field: 'skills', categories: ['skill'], entry: 'Sinnenschärfe 7', name: 'Sinnenschärfe', value: 7, fallback: ' Sinnenschärfe 7 ' },
    ]);
    expect(Object.keys(combatStats)).toEqual(['equipment']);
  });

  it('parses a trailing number, signed or not, and nothing else', () => {
    expect(parseRuleEntry('Schwimmen 6')).toEqual({ name: 'Schwimmen', value: 6 });
    expect(parseRuleEntry('Jähzorn -2')).toEqual({ name: 'Jähzorn', value: -2 });
    expect(parseRuleEntry('Aquatisches Lebewesen I')).toEqual({ name: 'Aquatisches Lebewesen I', value: null });
    expect(parseRuleEntry('Schwimmen6')).toEqual({ name: 'Schwimmen6', value: null });
  });

  it('drops the feats key when every feat was linked', () => {
    const { combatStats } = splitForPerson(dsa4, { ...stats, feats: [{ ruleId: 'r-wucht', name: 'Wuchtschlag' }] }, codes);
    expect('feats' in combatStats).toBeFalse();
  });

  it('keeps everything else, unknown keys included, in combat stats', () => {
    const { combatStats } = splitForPerson(dsa4, stats, codes);
    expect(Object.keys(combatStats).sort()).toEqual(
      ['attacks', 'gs', 'gw', 'ini', 'source', 'special']);
  });

  it('can turn Markdown fields into info boxes instead', () => {
    const { combatStats, infos } = splitForPerson(dsa4, stats, codes, { markdownAsInfo: true });
    expect(infos).toEqual([{ label: 'Besonderheiten', text: 'Zieht Opfer unter Wasser.' }]);
    expect('special' in combatStats).toBeFalse();
  });

  it('does not change its input', () => {
    const copy = structuredClone(stats);
    splitForPerson(dsa4, stats, codes, { markdownAsInfo: true });
    expect(stats).toEqual(copy);
  });

  it('copies the base attributes, keyed by their attribute codes', () => {
    const { attributes } = splitForPerson(dsa4, { mu: 12, kk: 15, ge: 11 }, ['mu', 'ge', 'kk']);
    expect(attributes).toEqual([{ type: 'mu', value: 12 }, { type: 'ge', value: 11 }, { type: 'kk', value: 15 }]);
  });
});
