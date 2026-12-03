import { diffStats, mergeStats, overridesFrom } from './merge';
import { dsa4 } from './testing/dsa4';

const krieger = {
  lep: 30,
  asp: 0,
  gs: '4/5/20',
  attacks: [
    { id: 'biss', name: 'Biss', kind: 'nah', at: 12, tp: '1W6+2' },
    { id: 'klaue', name: 'Klauen', kind: 'nah', at: 10, tp: '1W6' },
  ],
  feats: [{ name: 'Wuchtschlag' }],
  vulnerabilities: ['Feuer'],
  special: 'Ziehen Opfer unter Wasser.',
};

describe('stat-blocks mergeStats', () => {
  it('returns the base unchanged for empty overrides', () => {
    expect(mergeStats(dsa4, krieger, {})).toEqual(krieger);
  });

  it('replaces scalars', () => {
    expect(mergeStats(dsa4, krieger, { lep: 40, gs: '5/6/20' })).toEqual({ ...krieger, lep: 40, gs: '5/6/20' });
  });

  it('removes a field on null', () => {
    const { asp, ...rest } = krieger;
    expect(mergeStats(dsa4, krieger, { asp: null })).toEqual(rest);
  });

  it('changes one attack by id without repeating the others', () => {
    const merged = mergeStats(dsa4, krieger, { attacks: [{ id: 'klaue', at: 13 }] });
    expect(merged['attacks']).toEqual([krieger.attacks[0], { ...krieger.attacks[1], at: 13 }]);
  });

  it('adds an attack after the inherited ones', () => {
    const dampf = { id: 'dampf', name: 'Dampfstrahl', kind: 'fern', at: 14, tp: '2W6' };
    expect(mergeStats(dsa4, krieger, { attacks: [dampf] })['attacks']).toEqual([...krieger.attacks, dampf]);
  });

  it('removes a single attack', () => {
    expect(mergeStats(dsa4, krieger, { attacks: [{ id: 'biss', _remove: true }] })['attacks'])
      .toEqual([krieger.attacks[1]]);
  });

  it('removes a field inside an attack on null', () => {
    const base = { attacks: [{ id: 'biss', name: 'Biss', at: 12, pa: 6, tp: '1W6' }] };
    expect(mergeStats(dsa4, base, { attacks: [{ id: 'biss', pa: null }] })['attacks'])
      .toEqual([{ id: 'biss', name: 'Biss', at: 12, tp: '1W6' }]);
  });

  it('replaces tags and rule references as a whole', () => {
    const merged = mergeStats(dsa4, krieger, { vulnerabilities: ['Eis'], feats: [] });
    expect(merged['vulnerabilities']).toEqual(['Eis']);
    expect(merged['feats']).toEqual([]);
  });

  it('keeps unknown keys of both sides', () => {
    expect(mergeStats(dsa4, { ...krieger, ko: 12 }, { zz: 1 })).toEqual({ ...krieger, ko: 12, zz: 1 });
  });

  it('does not touch its inputs', () => {
    const base = structuredClone(krieger);
    const overrides = { attacks: [{ id: 'biss', at: 1 }] };
    mergeStats(dsa4, base, overrides);
    expect(base).toEqual(krieger);
    expect(overrides).toEqual({ attacks: [{ id: 'biss', at: 1 }] });
  });

  it('lets base edits show through where the variant has no override (errata)', () => {
    const overrides = { lep: 40 };
    const fixedBase = { ...krieger, attacks: [{ ...krieger.attacks[0], tp: '1W6+3' }, krieger.attacks[1]] };
    expect(mergeStats(dsa4, fixedBase, overrides)['attacks']).toEqual(fixedBase.attacks);
  });
});

describe('stat-blocks diffStats', () => {
  it('lists the paths a resolved variant changes', () => {
    const resolved = mergeStats(dsa4, krieger, {
      lep: 40,
      asp: null,
      attacks: [{ id: 'klaue', at: 13 }, { id: 'dampf', name: 'Dampfstrahl', kind: 'fern', at: 14, tp: '2W6' }],
      vulnerabilities: ['Eis'],
    });
    expect(diffStats(dsa4, krieger, resolved)).toEqual([
      'asp', 'attacks[dampf]', 'attacks[klaue].at', 'lep', 'vulnerabilities',
    ]);
  });

  it('marks a removed attack', () => {
    const resolved = mergeStats(dsa4, krieger, { attacks: [{ id: 'biss', _remove: true }] });
    expect(diffStats(dsa4, krieger, resolved)).toEqual(['attacks[biss]']);
  });
});

describe('stat-blocks overridesFrom', () => {
  const roundTrip = (edited: Record<string, unknown>) => {
    const overrides = overridesFrom(dsa4, krieger, edited);
    expect(mergeStats(dsa4, krieger, overrides)).toEqual(edited);
    return overrides;
  };

  it('is empty when nothing changed', () => {
    expect(roundTrip(structuredClone(krieger))).toEqual({});
  });

  it('keeps changed scalars and marks removed ones with null', () => {
    const { asp, ...rest } = krieger;
    expect(roundTrip({ ...rest, lep: 40 })).toEqual({ lep: 40, asp: null });
  });

  it('stores only the changed fields of an attack', () => {
    const edited = { ...krieger, attacks: [krieger.attacks[0], { ...krieger.attacks[1], at: 13 }] };
    expect(roundTrip(edited)).toEqual({ attacks: [{ id: 'klaue', at: 13 }] });
  });

  it('removes a field inside an attack with null', () => {
    const base = { attacks: [{ id: 'biss', name: 'Biss', at: 12, pa: 6, tp: '1W6' }] };
    const edited = { attacks: [{ id: 'biss', name: 'Biss', at: 12, tp: '1W6' }] };
    const overrides = overridesFrom(dsa4, base, edited);
    expect(overrides).toEqual({ attacks: [{ id: 'biss', pa: null }] });
    expect(mergeStats(dsa4, base, overrides)).toEqual(edited);
  });

  it('adds and removes attacks', () => {
    const dampf = { id: 'dampf', name: 'Dampfstrahl', kind: 'fern', at: 14, tp: '2W6' };
    const edited = { ...krieger, attacks: [krieger.attacks[1], dampf] };
    expect(roundTrip(edited)).toEqual({ attacks: [{ id: 'biss', _remove: true }, dampf] });
  });

  it('replaces lists as a whole', () => {
    expect(roundTrip({ ...krieger, vulnerabilities: ['Feuer', 'Eis'] })).toEqual({ vulnerabilities: ['Feuer', 'Eis'] });
  });

  it('keeps values of keys the schema does not know', () => {
    expect(roundTrip({ ...krieger, ko: 14 })).toEqual({ ko: 14 });
  });
});
