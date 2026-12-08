import { formatDice, parseDice, rollDice } from './dice';

describe('stat-blocks dice', () => {
  it('parses German and English notation', () => {
    expect(parseDice('16+1W6')).toEqual({ dice: [{ count: 1, sides: 6 }], modifier: 16 });
    expect(parseDice('2W6+6')).toEqual({ dice: [{ count: 2, sides: 6 }], modifier: 6 });
    expect(parseDice('1d20-2')).toEqual({ dice: [{ count: 1, sides: 20 }], modifier: -2 });
  });

  it('reads a bare W as one die and tolerates spaces and case', () => {
    expect(parseDice(' w6 + 3 ')).toEqual({ dice: [{ count: 1, sides: 6 }], modifier: 3 });
    expect(parseDice('2D6')).toEqual({ dice: [{ count: 2, sides: 6 }], modifier: 0 });
  });

  it('keeps several dice terms and subtracts negative ones', () => {
    expect(parseDice('1W6+1W20-1W6+2')).toEqual({
      dice: [{ count: 1, sides: 6 }, { count: 1, sides: 20 }, { count: -1, sides: 6 }],
      modifier: 2,
    });
  });

  it('accepts a plain number', () => {
    expect(parseDice('12')).toEqual({ dice: [], modifier: 12 });
  });

  it('rejects what is not a dice expression', () => {
    for (const bad of ['', 'W', '1W', '1W0', '0W6', '2W6+', '+', 'abc', '1W6 x 2', '1W6++2', '4/5/20']) {
      expect(parseDice(bad)).withContext(bad).toBeNull();
    }
  });

  it('formats back in the notation the system uses', () => {
    expect(formatDice(parseDice('16 + 1w6')!)).toBe('1W6+16');
    expect(formatDice(parseDice('1d20-2')!, 'd')).toBe('1d20-2');
    expect(formatDice(parseDice('12')!)).toBe('12');
  });

  it('rolls dice plus modifier from the random source', () => {
    const roll = (text: string, random: () => number) => rollDice(parseDice(text)!, random);
    expect(roll('16+1W6', () => 0)).toBe(17);
    expect(roll('16+1W6', () => 0.999)).toBe(22);
    expect(roll('2W6+6', () => 0)).toBe(8);
    expect(roll('1d20-2', () => 0)).toBe(-1);
    expect(roll('10-1W6', () => 0)).toBe(9);
  });
});
