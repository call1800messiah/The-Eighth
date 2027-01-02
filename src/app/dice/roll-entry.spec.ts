import { DEFAULT_COMBAT_ROLL_RULES } from '../combat/attack-rolls';
import { RollType } from './enums/roll-type.enum';
import { rollEntry } from './roll-entry';

describe('rollEntry', () => {
  const rules = DEFAULT_COMBAT_ROLL_RULES;

  it('shows an attribute check with what is left and the die', () => {
    expect(rollEntry({ type: RollType.Attribute, name: 'Mut', attribute: 12, modifier: 0, roll: 9 }, rules))
      .toEqual({ what: 'Mut-Probe', result: 'Erfolg!', tone: 'success', details: '3 · 9/12' });
  });

  it('calls a 1 on an attribute check Meisterlich and a 20 Patzer', () => {
    expect(rollEntry({ type: RollType.Attribute, attribute: 5, modifier: 0, roll: 1 }, rules).result).toBe('Meisterlich!');
    expect(rollEntry({ type: RollType.Attribute, attribute: 19, modifier: 0, roll: 20 }, rules).result).toBe('Patzer!');
  });

  it('shows a failed talent check with its three dice', () => {
    const roll = { type: RollType.Skill, name: 'Klettern', attributes: [12, 13, 14], rolls: [7, 18, 3], skillPoints: 4, modifier: 0 };
    expect(rollEntry(roll, rules))
      .toEqual({ what: 'Klettern-Probe', result: 'Verkackt!', tone: 'failure', details: '-1/4 · 7/12, 18/13, 3/14' });
  });

  it('adds up plain damage with its bonus', () => {
    expect(rollEntry({ type: RollType.Damage, rolls: [2, 5], diceType: 6, modifier: 3 }, rules))
      .toEqual({ what: '2W6+3 Schaden', result: '10 TP', tone: null, details: '2, 5' });
  });

  it('shows one plain die without repeating it as detail', () => {
    expect(rollEntry({ type: RollType.Dice, rolls: [12], diceType: 20 }, rules))
      .toEqual({ what: '1W20', result: '12', tone: null, details: '' });
  });
});
