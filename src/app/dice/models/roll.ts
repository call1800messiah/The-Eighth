import { RollType } from '../enums/roll-type.enum';
import { Die } from '../enums/die.enum';

export interface Roll {
  /** The rolls row id; unset on a roll not yet stored. */
  id?: string;
  isPrivate: boolean;
  owner: string;
  created: Date;
  type: RollType;
}

export interface AttributeRoll extends Roll {
  attribute: number;
  modifier: number;
  name?: string;
  roll: number;
}

export interface DamageRoll extends Roll {
  rolls: [];
  diceType: Die;
  modifier: number;
}

export interface DiceRoll extends Roll {
  rolls: number[];
  diceType: Die;
}

/** A dice expression rolled for something, e.g. "Initiative" with 12+1W6. */
export interface NamedDiceRoll extends Roll {
  name: string;
  expression: string;
  total: number;
}

export interface SkillRoll extends Roll {
  attributes: [number, number, number];
  modifier: number;
  name?: string;
  rolls: [number, number, number];
  skillPoints: number;
}

/** An attack or parry check (#84); modifier is the Erschwernis, positive is harder. */
export interface CheckRoll extends Roll {
  name: string;
  attribute: number;
  modifier: number;
  roll: number;
  confirmation: number | null;
  hitLocation: string | null;
  combatantId: string | null;
}

/** A weapon's TP roll (#84); modifier is a TP bonus, positive is more. */
export interface WeaponDamageRoll extends Roll {
  name: string;
  expression: string;
  total: number;
  modifier: number;
  combatantId: string | null;
  targetCombatantId: string | null;
  damageStatus: 'pending' | 'applied' | 'rejected' | null;
  damageApplied: number | null;
}
