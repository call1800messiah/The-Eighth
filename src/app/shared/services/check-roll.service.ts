import { Injectable, inject, signal } from '@angular/core';
import { distinctUntilChanged, map, skip } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { DiceRollerService } from '../../dice/services/dice-roller.service';

export interface CheckResult {
  name: string;
  /** The modifier as the user set it: +N is easier. */
  modifier: number;
  dice: number[];
  success: boolean;
  text: string;
}

const FAILED = 'Würfeln hat nicht geklappt.';

/** "+3", "−2" (U+2212), "" for 0. */
export const formatModifier = (modifier: number): string =>
  modifier > 0 ? `+${modifier}` : modifier < 0 ? `−${-modifier}` : '';

/**
 * Rolls from value buttons (the Werte tab, the Held panel) with one shared
 * modifier, which applies to the next roll and then resets. +N always makes
 * a check easier, in both editions (the user's house rule, against DSA 4
 * RAW); the old check code reads the sign per check type, so it is
 * converted here, and `rolls.modifier` keeps the old convention. Combat
 * attack rolls have their own Erschwernis and do not use this.
 */
@Injectable({ providedIn: 'root' })
export class CheckRollService {
  private readonly dice = inject(DiceRollerService);
  private readonly toast = inject(ToastService);

  private readonly modifierState = signal(0);
  private readonly lastRollState = signal<CheckResult | null>(null);
  readonly modifier = this.modifierState.asReadonly();
  readonly lastRoll = this.lastRollState.asReadonly();

  constructor() {
    // Someone else at this device starts with a clean slate.
    inject(AuthService).user$.pipe(
      map(user => user?.id ?? null),
      distinctUntilChanged(),
      skip(1),
    ).subscribe(() => {
      this.modifierState.set(0);
      this.lastRollState.set(null);
    });
  }

  setModifier(value: number): void {
    this.modifierState.set(value);
  }

  step(delta: 1 | -1): void {
    this.modifierState.update(value => value + delta);
  }

  /** One d20 against the attribute; null when it could not be rolled. */
  rollAttribute(name: string, value: number): CheckResult | null {
    const modifier = this.modifier();
    return this.finish(name, modifier, () => {
      const check = this.dice.attributeCheck(value, -modifier, name);
      const [die] = check.dice;
      // As the roll history reads it: a 1 always succeeds, a 20 always fails.
      if (die === 1 || die === 20) {
        return { dice: check.dice, success: die === 1, rest: '', word: die === 1 ? 'Meisterlich' : 'Patzer' };
      }
      return { dice: check.dice, success: check.result >= 0, rest: '' };
    });
  }

  /** Three d20 against the attributes, with the talent value; null when it could not be rolled. */
  rollSkill(name: string, attributes: [number, number, number], skill: number): CheckResult | null {
    const modifier = this.modifier();
    return this.finish(name, modifier, () => {
      // The edition the dice service validates by, so the sign always fits.
      const edition = this.dice.edition;
      if (edition === null) {
        throw new Error('The rules have not loaded yet');
      }
      const fifth = edition === 5;
      const check = this.dice.skillCheck(attributes[0], attributes[1], attributes[2], skill, fifth ? modifier : -modifier, name);
      // Edition 4 returns at least 1 on a success; edition 5 may leave 0.
      const success = fifth ? check.result >= 0 : check.result > 0;
      return { dice: check.dice, success, rest: `, ${check.result} ${fifth ? 'FP' : 'TaP*'} übrig` };
    });
  }

  private finish(
    name: string,
    modifier: number,
    roll: () => { dice: number[]; success: boolean; rest: string; word?: string },
  ): CheckResult | null {
    let outcome: { dice: number[]; success: boolean; rest: string; word?: string };
    try {
      outcome = roll();
    } catch (error) {
      console.error('Rolling failed', error);
      this.toast.show(FAILED);
      return null;
    }
    const head = [name, formatModifier(modifier)].filter(Boolean).join(' ');
    const text = [head, ...outcome.dice, outcome.word ?? (outcome.success ? `Gelungen${outcome.rest}` : 'Misslungen')].join(' · ');
    const result: CheckResult = { name, modifier, dice: outcome.dice, success: outcome.success, text };
    this.modifierState.set(0);
    this.lastRollState.set(result);
    this.toast.show(text);
    return result;
  }
}
