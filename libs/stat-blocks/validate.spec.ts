import { validateSchema, validateStats } from './validate';
import { dsa4 } from './testing/dsa4';

const ork = {
  ini: '10+1W6',
  lep: 30,
  aup: 30,
  rs: 2,
  mr: 1,
  gs: '7',
  attacks: [{ id: 'a1', name: 'Säbel', kind: 'nah', at: 12, pa: 8, tp: '1W6+3' }],
  feats: [{ ruleId: 'rule-wuchtschlag', name: 'Wuchtschlag' }, { name: 'Niederwerfen' }],
  vulnerabilities: [],
  special: 'Greift in Rudeln an.',
  source: 'ZBA 120',
};

describe('stat-blocks validateStats', () => {
  it('accepts a complete stat block', () => {
    expect(validateStats(dsa4, ork)).toEqual({ errors: [], unknown: [] });
  });

  it('names the field of each error, including inside groups', () => {
    const result = validateStats(dsa4, {
      ...ork,
      lep: 'viel',
      ini: '4/5/20',
      attacks: [ork.attacks[0], { id: 'a2', name: 'Biss', kind: 'magisch', at: 10, tp: 'W' }],
    });
    expect(result.errors.map((e) => e.path)).toEqual(['ini', 'lep', 'attacks[1].kind', 'attacks[1].tp']);
    expect(result.errors[0].message).toContain('dice');
  });

  it('requires non-optional scalar fields but not optional ones', () => {
    const { lep, ...noLep } = ork;
    expect(validateStats(dsa4, noLep).errors.map((e) => e.path)).toEqual(['lep']);
    expect(validateStats(dsa4, ork).errors).toEqual([]); // asp, gw, size are optional and absent
  });

  it('treats lists, markdown and groups as empty when missing', () => {
    const { attacks, feats, vulnerabilities, special, ...bare } = ork;
    expect(validateStats(dsa4, bare).errors).toEqual([]);
  });

  it('requires a unique id on every item of a repeatable group', () => {
    const result = validateStats(dsa4, {
      ...ork,
      attacks: [ork.attacks[0], { ...ork.attacks[0] }, { name: 'Klaue', kind: 'nah', at: 9, tp: '1W6' }],
    });
    expect(result.errors.map((e) => e.path)).toEqual(['attacks[1].id', 'attacks[2].id']);
  });

  it('checks list types', () => {
    const result = validateStats(dsa4, { ...ork, resistances: ['Feuer', 3], feats: [{ ruleId: 'x' }] });
    expect(result.errors.map((e) => e.path)).toEqual(['feats[0].name', 'resistances[1]']);
  });

  it('keeps unknown keys and reports them instead of failing', () => {
    const result = validateStats(dsa4, { ...ork, ko: 14, attacks: [{ ...ork.attacks[0], reach: 'lang' }] });
    expect(result.errors).toEqual([]);
    expect(result.unknown).toEqual(['attacks[0].reach', 'ko']);
  });

  it('in partial mode (variant overrides) requires nothing and allows null', () => {
    const result = validateStats(dsa4, {
      lep: 40,
      asp: null,
      attacks: [{ id: 'a1', at: 14 }, { id: 'a9', _remove: true }],
    }, { partial: true });
    expect(result).toEqual({ errors: [], unknown: [] });
  });

  it('in partial mode still checks the values that are given', () => {
    const result = validateStats(dsa4, { lep: 'x', attacks: [{ at: 14 }] }, { partial: true });
    expect(result.errors.map((e) => e.path)).toEqual(['lep', 'attacks[0].id']);
  });

  it('rejects stats that are not an object', () => {
    expect(validateStats(dsa4, [] as any).errors[0].path).toBe('');
  });
});

describe('stat-blocks validateSchema', () => {
  it('accepts the DSA 4 schema', () => {
    expect(validateSchema(dsa4)).toEqual([]);
  });

  it('reports broken definitions', () => {
    expect(validateSchema({
      fields: [
        { key: 'a', type: 'number' },
        { key: 'a', type: 'text' },
        { key: 'b', type: 'enum' },
        { key: 'c', type: 'rule_refs' },
        { key: 'd', type: 'group', fields: [] },
        { key: 'e', type: 'colour' as any },
      ],
    })).toEqual([
      'a: duplicate key',
      'b: enum needs values',
      'c: rule_refs needs a category',
      'd: group needs fields',
      'e: unknown type "colour"',
    ]);
  });
});
