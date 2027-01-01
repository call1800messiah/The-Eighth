import { checkResult, type CombatRollRules } from '../combat/attack-rolls';
import { RollType } from './enums/roll-type.enum';
import { DiceRollerService } from './services/dice-roller.service';

/** One line of the roll log: what was rolled, its result and the dice behind it. */
export interface RollEntry {
  what: string;
  result: string;
  tone: 'success' | 'failure' | null;
  details: string;
}

export interface RollEntryContext {
  combatRules: CombatRollRules;
  /** Points left of an edition 4 talent check. */
  skillPointsLeft: (roll: any) => number;
  /** Points left of an edition 5 talent check; 0 still passes. */
  skill5PointsLeft: (roll: any) => number;
}

/** " (+3)" for a modifier in the house rule (+ is easier), nothing for 0. */
const modifierText = (easier: number) => easier === 0 ? '' : ` (${easier > 0 ? '+' : ''}${easier})`;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

const checkOutcome = (special: number, success: boolean): Pick<RollEntry, 'result' | 'tone'> => {
  if (special === 1) return { result: 'Meisterlich!', tone: 'success' };
  if (special === -1) return { result: 'Patzer!', tone: 'failure' };
  return success ? { result: 'Erfolg!', tone: 'success' } : { result: 'Verkackt!', tone: 'failure' };
};

const talentDetails = (roll: any, pointsLeft: number) =>
  `${pointsLeft}/${roll.skillPoints} · ` +
  [0, 1, 2].map(i => `${roll.rolls[i]}/${roll.attributes[i]}`).join(', ');

/**
 * How the roll log shows a stored roll. Attribute and edition 4 talent rolls
 * store the modifier as an Erschwernis (positive is harder) and are shown
 * negated; edition 5 talents, attacks and parries are shown as stored.
 */
export function rollEntry(roll: any, context: RollEntryContext): RollEntry {
  switch (roll.type) {
    case RollType.Attribute: {
      const special = roll.roll === 1 ? 1 : roll.roll === 20 ? -1 : 0;
      return {
        what: `${roll.name || 'Attribut'}-Probe${modifierText(-roll.modifier)}`,
        ...checkOutcome(special, roll.roll + roll.modifier <= roll.attribute),
        details: `${roll.attribute - (roll.roll + roll.modifier)} · ${roll.roll}/${roll.attribute}`,
      };
    }
    case RollType.Attack:
    case RollType.Parry: {
      const kind = roll.type === RollType.Parry ? 'parry' : 'attack';
      const check = checkResult(kind, roll.roll, roll.attribute, roll.modifier, context.combatRules);
      return {
        what: `${roll.name}: ${kind === 'parry' ? 'PA' : 'AT'} ${roll.attribute}${modifierText(roll.modifier)}`,
        result: check.success ? 'Erfolg' : 'Misserfolg',
        tone: check.success ? 'success' : 'failure',
        details: `gewürfelt ${roll.roll}`,
      };
    }
    case RollType.Damage:
      if (roll.expression) {
        return { what: roll.name, result: `${roll.total} TP`, tone: null, details: roll.expression };
      }
      return {
        what: `${roll.rolls.length}W${roll.diceType}${roll.modifier ? (roll.modifier > 0 ? '+' : '') + roll.modifier : ''} Schaden`,
        result: `${sum(roll.rolls) + roll.modifier} TP`,
        tone: null,
        details: roll.rolls.join(', '),
      };
    case RollType.Dice:
      if (roll.expression) {
        return { what: roll.name, result: `${roll.total}`, tone: null, details: roll.expression };
      }
      return {
        what: `${roll.rolls.length}W${roll.diceType}`,
        result: `${sum(roll.rolls)}`,
        tone: null,
        details: roll.rolls.join(', '),
      };
    case RollType.Skill: {
      const left = context.skillPointsLeft(roll);
      return {
        what: `${roll.name || 'Talent'}-Probe${modifierText(-roll.modifier)}`,
        ...checkOutcome(DiceRollerService.specialResult(roll.rolls), left > 0),
        details: talentDetails(roll, left),
      };
    }
    case RollType.Skill5: {
      const left = context.skill5PointsLeft(roll);
      return {
        what: `${roll.name || 'Talent'}-Probe${modifierText(roll.modifier)}`,
        ...checkOutcome(DiceRollerService.specialResult(roll.rolls), left >= 0),
        details: talentDetails(roll, left),
      };
    }
    default:
      return { what: roll.name ?? 'Wurf', result: '', tone: null, details: '' };
  }
}
