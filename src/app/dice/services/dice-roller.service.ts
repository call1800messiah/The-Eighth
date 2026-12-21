import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { parseDice, rollDice } from '@the-eighth/stat-blocks';

import type { AttributeRoll, CheckRoll, DamageRoll, DiceRoll, Roll, SkillRoll, WeaponDamageRoll } from '../models/roll';
import type { AuthUser } from '../../auth/models/auth-user';
import type { Rules } from '../../rules';
import { Die } from '../enums/die.enum';
import { RollType } from '../enums/roll-type.enum';
import type { CheckKind } from '../../combat/attack-rolls';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { DataService } from '../../core/services/data.service';
import { RulesService } from '../../rules/services/rules.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';


@Injectable({
  providedIn: 'root'
})
export class DiceRollerService {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private data = inject(DataService);
  private realtime = inject(RealtimeService);
  private rulesService = inject(RulesService);

  static collection = 'rolls';
  private rolls$: Observable<Roll[]>;
  private stats: Record<number, Record<number, number>> = {};
  private user: AuthUser;
  private rules: Rules;

  constructor() {
    this.user = this.auth.user;
    this.rulesService.getRulesConfig().then((rules) => this.rules = rules);
  }


  getRecentRolls(limit: number = 100): Observable<Roll[]> {
    if (!this.rolls$) {
      this.rolls$ = this.realtime.watch<any>(
        'rolls',
        query => query
          .select('*')
          .order('created_at', { ascending: false })
          .limit(limit),
        'rolls',
      ).pipe(
        map(rows => DiceRollerService.transformRolls(rows)),
      );
    }

    return this.rolls$;
  }



  /** The rules' edition (4 or 5); null until the rules have loaded. */
  get edition(): number | null {
    return this.rules?.edition ?? null;
  }


  rollAttributeCheck(attribute: number, modifier: number = 0, name?: string): number {
    return this.attributeCheck(attribute, modifier, name).result;
  }


  /** A d20 attribute check, stored; returns the die and attribute - (die + modifier). */
  attributeCheck(attribute: number, modifier: number = 0, name?: string): { dice: number[]; result: number } {
    const result = this.roll(Die.D20);
    this.storeRoll({
      attribute,
      created_at: new Date().toISOString(),
      modifier,
      name,
      owner_id: this.auth.user.id,
      roll: result,
      type: RollType.Attribute,
    });
    return { dice: [result], result: attribute - (result + modifier) };
  }


  /** Rolls a d20 attack or parry check and stores it; rejects with the database error. */
  async rollCheck(
    kind: CheckKind,
    combatantId: string,
    name: string,
    value: number,
    modifier: number,
  ): Promise<{ id: string; roll: number }> {
    const roll = this.roll(Die.D20);
    const id = await this.insertRoll({
      attribute: value,
      combatant_id: combatantId,
      modifier,
      name,
      roll,
      type: kind,
    });
    return { id, roll };
  }


  /** Rolls the d20 that confirms a critical or fumble and stores it on the check. */
  async rollConfirmation(rollId: string): Promise<number> {
    const confirmation = this.roll(Die.D20);
    await this.updateRoll(rollId, { confirmation });
    return confirmation;
  }


  async setHitLocation(rollId: string, location: string): Promise<void> {
    await this.updateRoll(rollId, { hit_location: location });
  }


  /** Rolls a weapon's TP expression (e.g. 1W6+7) plus a TP bonus and stores it. */
  async rollWeaponDamage(
    combatantId: string,
    name: string,
    expression: string,
    modifier: number,
  ): Promise<{ id: string; total: number }> {
    const parsed = parseDice(expression);
    if (!parsed) {
      throw new Error(`Ungültiger TP-Ausdruck: ${expression}`);
    }
    const total = rollDice(parsed) + modifier;
    const id = await this.insertRoll({
      combatant_id: combatantId,
      dice_rolls: [total - modifier],
      dice_type: expression,
      modifier,
      name,
      type: RollType.Damage,
    });
    return { id, total };
  }


  rollDamage(amount: number, type: Die, modifier: number = 0): number {
    const results = this.rollDice(amount, type);
    this.storeRoll({
      created_at: new Date().toISOString(),
      dice_type: 'd' + type,
      modifier,
      owner_id: this.user.id,
      dice_rolls: results,
      type: RollType.Damage,
    });
    return results.reduce((total, roll ) => total + roll, 0) + modifier;
  }


  rollDice(amount: number, type: Die, log = true): number[] {
    const results = [];

    for (let i = 0; i < amount; i++) {
      results.push(this.roll(type));
    }

    if(log) {
      this.storeRoll({
        created_at: new Date().toISOString(),
        dice_type: 'd' + type,
        owner_id: this.user.id,
        dice_rolls: results,
        type: RollType.Dice,
      });
    }
    return results;
  }


  rollSkillCheck(
    first: number,
    second: number,
    third: number,
    skill: number,
    modifier: number = 0,
    name?: string,
  ): number {
    return this.skillCheck(first, second, third, skill, modifier, name).result;
  }


  /** A three-d20 talent check (edition 4 or 5 rules), stored; returns the dice and the remaining points. */
  skillCheck(
    first: number,
    second: number,
    third: number,
    skill: number,
    modifier: number = 0,
    name?: string,
  ): { dice: [number, number, number]; result: number } {
    const rollResults = this.rollDice(3, Die.D20, false) as [number, number, number];
    const roll: SkillRoll = {
      attributes: [first, second, third],
      created: new Date(),
      isPrivate: false,
      modifier,
      name,
      owner: this.auth.user.id,
      rolls: rollResults,
      skillPoints: skill,
      type: this.rules.edition === 5 ? RollType.Skill5 : RollType.Skill,
    };

    this.storeRoll({
      attributes: [first, second, third],
      created_at: new Date().toISOString(),
      modifier,
      name,
      owner_id: this.auth.user.id,
      rolls: rollResults,
      skill_points: skill,
      type: roll.type,
    });

    const result = roll.type === RollType.Skill5 ? this.validateSkill5Check(roll) : this.validateSkillCheck(roll);
    return { dice: rollResults, result };
  }


  validateSkillCheck(roll: Partial<SkillRoll>): number {
    const effectiveSkill = roll.skillPoints - roll.modifier;
    let netSkill = effectiveSkill;
    let effectiveAttributes: [number, number, number];

    if (effectiveSkill < 0) {
      effectiveAttributes = [
        roll.attributes[0] + effectiveSkill,
        roll.attributes[1] + effectiveSkill,
        roll.attributes[2] + effectiveSkill
      ];
      if (effectiveAttributes[0] > roll.rolls[0] && effectiveAttributes[1] > roll.rolls[1] && effectiveAttributes[2] > roll.rolls[2]) {
        netSkill = 1;
      } else {
        netSkill = 0;
        for (let i = 0; i < 3; i++) {
          if (roll.rolls[i] > effectiveAttributes[i]) {
            netSkill -= roll.rolls[i] - effectiveAttributes[i];
          }
        }
      }
    } else {
      effectiveAttributes = roll.attributes;
      for (let i = 0; i < 3; i++) {
        if (roll.rolls[i] > effectiveAttributes[i]) {
          netSkill -= roll.rolls[i] - effectiveAttributes[i];
        }
      }
    }

    if (netSkill > roll.skillPoints) {
      netSkill = roll.skillPoints;
    }
    if (netSkill === 0) {
      netSkill = 1;
    }

    return netSkill;
  }


  validateSkill5Check(roll: Partial<SkillRoll>): number {
    const effectiveAttributes = roll.attributes.map((attr) => attr + roll.modifier);
    let netSkill = roll.skillPoints;

    for (let i = 0; i < 3; i++) {
      if (roll.rolls[i] > effectiveAttributes[i]) {
        netSkill -= roll.rolls[i] - effectiveAttributes[i];
      }
    }

    return netSkill;
  }


  private addRollToStats(type: Die, roll: number): void {
    if (!this.stats[type]) {
      this.stats[type] = {};
    }
    if (!this.stats[type][roll]) {
      this.stats[type][roll] = 1;
    } else {
      this.stats[type][roll]++;
    }
  }


  private roll(type: Die): number {
    const roll = Math.ceil(Math.random() * type);
    this.addRollToStats(type, roll);
    return roll;
  }


  private async insertRoll(row: Record<string, unknown>): Promise<string> {
    const { data, error } = await (this.api.from('rolls' as any)
      .insert({ ...row, owner_id: this.auth.user.id })
      .select('id')
      .single()) as { data: any; error: any };
    if (error || !data) {
      throw new Error(error?.message ?? 'Wurf konnte nicht gespeichert werden');
    }
    return data.id;
  }


  private async updateRoll(rollId: string, changes: Record<string, unknown>): Promise<void> {
    const { error } = await (this.api.from('rolls' as any)
      .update(changes)
      .eq('id', rollId)) as { error: any };
    if (error) {
      throw new Error(error.message ?? 'Wurf konnte nicht gespeichert werden');
    }
  }


  private storeRoll(roll: any) {
    this.data.store(roll, DiceRollerService.collection);
  }


  private static transformRolls(rows: any[]): Roll[] {
    return rows.map(row => DiceRollerService.transformRoll(row));
  }


  static transformRoll(row: any): Roll {
    let roll: Roll | AttributeRoll | CheckRoll | DamageRoll | WeaponDamageRoll | DiceRoll | SkillRoll = {
      id: row.id,
      created: row.created_at ? new Date(row.created_at) : new Date(),
      isPrivate: false,
      owner: row.owner_id,
      type: row.type,
    };
    switch (row.type) {
      case RollType.Attack:
      case RollType.Parry:
        roll = {
          ...roll,
          attribute: row.attribute,
          combatantId: row.combatant_id ?? null,
          confirmation: row.confirmation ?? null,
          hitLocation: row.hit_location ?? null,
          modifier: row.modifier ?? 0,
          name: row.name,
          roll: row.roll,
        };
        break;
      case RollType.Attribute:
        roll = { ...roll, attribute: row.attribute, modifier: row.modifier, name: row.name, roll: row.roll };
        break;
      case RollType.Damage:
        if (row.name != null) {
          const modifier = row.modifier ?? 0;
          const dice: number[] = row.dice_rolls ?? [];
          roll = {
            ...roll,
            combatantId: row.combatant_id ?? null,
            damageApplied: row.damage_applied ?? null,
            damageStatus: row.damage_status ?? null,
            expression: row.dice_type,
            modifier,
            name: row.name,
            targetCombatantId: row.target_combatant_id ?? null,
            total: dice.reduce((sum, die) => sum + die, 0) + modifier,
          };
        } else {
          roll = { ...roll, rolls: row.dice_rolls, diceType: Number(String(row.dice_type).replace(/^d/i, '')), modifier: row.modifier };
        }
        break;
      case RollType.Dice:
        roll = { ...roll, diceType: Number(String(row.dice_type).replace(/^d/i, '')), rolls: row.dice_rolls };
        break;
      case RollType.Skill:
      case RollType.Skill5:
        roll = { ...roll, attributes: row.attributes, modifier: row.modifier, name: row.name, rolls: row.rolls, skillPoints: row.skill_points };
        break;
    }
    return roll;
  }
}
