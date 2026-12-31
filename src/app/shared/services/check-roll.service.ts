import { Injectable, inject, signal } from '@angular/core';
import { distinctUntilChanged, map, skip } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../core/services/toast.service';
import { CheckOutcome, DiceRollerService } from '../../dice/services/dice-roller.service';

export interface CheckResult {
  name: string;
  /** The modifier as the user set it: +N is easier. */
  modifier: number;
  dice: number[];
  success: boolean;
  /** Two 20s of a talent check, or a 20 on an attribute. */
  fumble?: boolean;
  /** What a successful talent check left (TaP* or FP), else 0. */
  points?: number;
  /** "Mechanik +3" */
  title: string;
  /** "Gelungen, 14 TaP* übrig", "Misslungen", "Meisterlich", "Patzer" */
  outcome: string;
  /** The toast: title, dice and outcome. */
  text: string;
}

const FAILED = 'Würfeln hat nicht geklappt.';
const NOT_SAVED = 'Der Wurf wurde nicht gespeichert.';

/** "+3", "−2" (U+2212), "" for 0. */
export const formatModifier = (modifier: number): string =>
  modifier > 0 ? `+${modifier}` : modifier < 0 ? `−${-modifier}` : '';

/**
 * Rolls from value buttons (the Werte tab, the Held panel, combat) with one shared
 * modifier, which applies to the next roll and then resets. +N makes a check
 * easier, in both editions (the user's house rule, against DSA 4 RAW);
 * DiceRollerService applies it and decides success, Meisterlich and Patzer,
 * so the toast and the roll history agree. AttackRollService uses the same
 * modifier for AT and PA.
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

  /** Weapon and initiative rolls share the panel result with attribute checks. */
  showResult(result: CheckResult): void {
    this.lastRollState.set(result);
    this.toast.show(result.text);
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
    return this.finish(name, modifier, '', () => this.dice.attributeCheck(value, modifier, name));
  }

  /**
   * Three d20 against the attributes, with the talent value; null when it could
   * not be rolled. `difficulty` makes this check harder, on top of the modifier.
   */
  rollSkill(name: string, attributes: [number, number, number], skill: number, difficulty = 0): CheckResult | null {
    const modifier = this.modifier() - difficulty;
    const points = this.dice.edition === 5 ? 'FP' : 'TaP*';
    return this.finish(name, modifier, points, () =>
      this.dice.skillCheck(attributes[0], attributes[1], attributes[2], skill, modifier, name));
  }

  /** `points`: the word for what a talent check leaves; empty for an attribute check. */
  private finish(name: string, modifier: number, points: string, roll: () => CheckOutcome): CheckResult | null {
    let check: CheckOutcome;
    try {
      check = roll();
    } catch (error) {
      console.error('Rolling failed', error);
      this.toast.show(FAILED);
      return null;
    }
    const outcome = check.special === 1 ? 'Meisterlich'
      : check.special === -1 ? 'Patzer'
      : check.success ? (points ? `Gelungen, ${check.result} ${points} übrig` : 'Gelungen')
      : 'Misslungen';
    const title = [name, formatModifier(modifier)].filter(Boolean).join(' ');
    const text = [title, ...check.dice, outcome].join(' · ');
    const result: CheckResult = {
      name, modifier, dice: check.dice, success: check.success, fumble: check.special === -1,
      // A success always leaves at least 1 in edition 4, two 1s included.
      points: points && check.success ? Math.max(check.result, this.dice.edition === 5 ? 0 : 1) : 0,
      title, outcome, text,
    };
    // The dice were rolled: the modifier is used up even if saving fails.
    this.modifierState.set(0);
    this.showResult(result);
    check.saved.then(saved => {
      if (!saved) {
        this.toast.show(NOT_SAVED);
      }
    });
    return result;
  }
}
