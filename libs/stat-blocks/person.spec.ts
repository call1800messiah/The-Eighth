import { splitForPerson } from './person';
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

  it('links feats that point at a rule and keeps the rest by name', () => {
    const { featRefs, combatStats } = splitForPerson(dsa4, stats, codes);
    expect(featRefs).toEqual([{ field: 'feats', rule_id: 'r-wucht', name: 'Wuchtschlag' }]);
    expect(combatStats['feats']).toEqual([{ name: 'Unterwasserkampf' }]);
  });

  it('drops the feats key when every feat was linked', () => {
    const { combatStats } = splitForPerson(dsa4, { ...stats, feats: [{ ruleId: 'r-wucht', name: 'Wuchtschlag' }] }, codes);
    expect('feats' in combatStats).toBeFalse();
  });

  it('keeps everything else, unknown keys included, in combat stats', () => {
    const { combatStats } = splitForPerson(dsa4, stats, codes);
    expect(Object.keys(combatStats).sort()).toEqual(
      ['attacks', 'feats', 'gs', 'gw', 'ini', 'skills', 'source', 'special']);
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
