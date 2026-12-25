import { combatValues } from './combat-values';

describe('Character combat bases', () => {
  const attributes = ['mu', 'in', 'ge', 'kk', 'ko', 'ff'].map(type => ({ type, current: 13, max: 13 }));

  it('uses the DSA 4 base only when all operands are available', () => {
    const values = combatValues(attributes, 4);
    expect(values).toContain({ code: 'ini', value: 10, calculated: true });
    expect(values).toContain({ code: 'at', value: 8, calculated: true });
    expect(combatValues([], 4)).toEqual([]);
    expect(combatValues(attributes, 5)).toEqual([]);
  });

  it('takes initiative from the stored value, then the stat block, then the base', () => {
    const ini = (extra: typeof attributes, stats: Record<string, unknown> | null) =>
      combatValues([...attributes, ...extra], 4, stats as any).find(v => v.code === 'ini');
    expect(ini([], { ini: '16+1W6' })).toEqual({ code: 'ini', value: '16+1W6', calculated: false });
    expect(ini([{ type: 'ini', current: 12, max: 12 }], { ini: '16+1W6' })?.value).toBe(12);
    expect(ini([], { ini: 'schnell' })).toEqual({ code: 'ini', value: 10, calculated: true });
    expect(ini([], null)?.value).toBe(10);
  });

  it('prefers a saved value including zero', () => {
    const values = combatValues([...attributes, { type: 'at', current: 0, max: 8 }], 4);
    expect(values.find(v => v.code === 'at')).toEqual({ code: 'at', value: 0, calculated: false });
  });
});
