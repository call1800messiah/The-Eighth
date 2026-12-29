import type { CombatState } from '../shared/models/combat-state';
import { modifierSum, modifierText, sameWound, stateRows, sumText } from './state-modifiers';

describe('state modifiers', () => {
  const state = (name: string, modifiers: Record<string, number | string>): CombatState =>
    ({ name, modifiers: Object.entries(modifiers).map(([target, value]) => ({ target, value })) });
  const lying = state('Liegend', { AT: -3, PA: -3 });
  const leg = (level: number) => state(`Beinwunde Rechts ${level}`, { AT: -2, PA: -2, GE: -2, IB: -2, GS: -1 });
  const belly = (level: number) => state(`Bauchwunde ${level}`, { AT: -1, PA: -1, LeP: '-1W6' });
  const text = (states: CombatState[]) => stateRows(states).map(row => `${row.name}: ${modifierText(row.modifiers)}`);

  it('writes penalties with a minus sign and keeps dice as they are', () => {
    expect(modifierText([{ target: 'AT', value: -3 }, { target: 'PA', value: 2 }, { target: 'INI', value: '-1W6' }, { target: 'Sturz', value: '' }]))
      .toBe('AT −3 · PA +2 · INI −1W6 · Sturz');
  });

  it('shows Liegend as −3, as a position', () => {
    expect(text([lying])).toEqual(['Liegend: AT −3 · PA −3']);
    expect(stateRows([lying])[0].neutral).toBeTrue();
    expect(stateRows([leg(1)])[0].neutral).toBeFalse();
  });

  it('counts a wound once per level, but names its dice', () => {
    expect(text([belly(1)])).toEqual(['Bauchwunde 1: AT −1 · PA −1 · LeP −1W6']);
    expect(text([belly(3)])).toEqual(['Bauchwunde 3: AT −3 · PA −3 · LeP −1W6 je Wunde']);
  });

  it('keeps effects other than plain dice as written', () => {
    expect(text([state('Bauchwunde 3', { LeP: '-1W6, -1 pro KR', Bewusstlos: '1W20 KR' })]))
      .toEqual(['Bauchwunde 3: LeP −1W6, −1 pro KR · Bewusstlos 1W20 KR']);
  });

  it('counts only the highest level of a wound entered more than once', () => {
    const rows = stateRows([leg(1), lying, leg(2), leg(2)]);
    expect(rows.map(row => row.name)).toEqual(['Liegend', 'Beinwunde Rechts 2']);
    expect(rows[1].names).toEqual(['Beinwunde Rechts 2', 'Beinwunde Rechts 1']);
  });

  it('tells wounds in different places apart, and other numbered states from wounds', () => {
    expect(sameWound('Armwunde Links 1', 'Armwunde Links 3')).toBeTrue();
    expect(sameWound('Armwunde Links 1', 'Armwunde Rechts 1')).toBeFalse();
    expect(sameWound('Liegend', 'Liegend')).toBeFalse();
    expect(text([state('Stufe 2', { AT: -1 })])).toEqual(['Stufe 2: AT −1']);
  });

  it('adds up wounds and states', () => {
    expect(sumText(stateRows([leg(1), lying]))).toBe('AT −5 · PA −5 · GE −2 · IB −2 · GS −1');
    expect(sumText(stateRows([leg(2), belly(1), lying]))).toBe('AT −8 · PA −8 · GE −4 · IB −4 · GS −2');
  });

  it('has no sum for a single state or without numbers, and drops what cancels out', () => {
    expect(sumText(stateRows([lying]))).toBe('');
    expect(sumText(stateRows([state('Blind', { 'GRW S.34': '' }), state('Taub', { 'GRW S.36': '' })]))).toBe('');
    expect(modifierSum([{ modifiers: [{ target: 'AT', value: 1 }] }, { modifiers: [{ target: 'AT', value: -1 }] }])).toEqual([]);
    expect(stateRows(null)).toEqual([]);
  });
});
