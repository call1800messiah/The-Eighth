import { Injectable, inject, signal } from '@angular/core';
import { Subscription } from 'rxjs';
import { distinctUntilChanged, map, skip } from 'rxjs/operators';
import type { Stats } from '@the-eighth/stat-blocks';

import { AuthService } from '../../core/services/auth.service';
import type { CombatRollRules } from '../../core/services/combat-roll-rules';
import { EnemySchemaService } from '../../core/services/enemy-schema.service';
import { ToastService } from '../../core/services/toast.service';
import { DiceRollerService } from '../../dice/services/dice-roller.service';
import { RulesService } from '../../rules/services/rules.service';
import { CheckRollService, formatModifier } from '../../shared/services/check-roll.service';
import { armorOf, checkResult, confirmResult, proposedDamage, type CheckKind, type CheckResult } from '../attack-rolls';
import type { Combatant } from '../models/combatant';
import { DamageRequestService } from './damage-request.service';

/** Who attacks. `key` is the same wherever they are shown, so every place shows the same last roll. */
export interface Attacker {
  key: string;
  /** Null for a character who is not in the fight. */
  combatantId: string | null;
}

export function attackerOf(combatant: Combatant): Attacker {
  return { key: combatant.person?.id ?? combatant.id, combatantId: combatant.id };
}

export interface AttackCheck {
  rollId: string;
  kind: CheckKind;
  /** "AT Dreizack" */
  name: string;
  /** As the user set it: +N is easier. */
  modifier: number;
  result: CheckResult;
  /** "Gelungen", "Patzer nicht bestätigt" */
  outcome: string;
  zone: string | null;
  rules: CombatRollRules;
  needsConfirmation: boolean;
}

export interface AttackDamage {
  rollId: string;
  name: string;
  total: number;
  /** Null until a target is chosen. */
  status: 'pending' | 'applied' | 'rejected' | null;
  /** The SP taken, once applied. */
  applied: number | null;
  targetName: string | null;
}

export interface AttackState {
  check: AttackCheck | null;
  damage: AttackDamage | null;
}

const EMPTY: AttackState = { check: null, damage: null };
const FAILED = 'Würfeln ist fehlgeschlagen.';

/**
 * Attack, parry and damage rolls, with the last check and damage of each
 * attacker. Uses the shared roll modifier (+N is easier) for AT and PA.
 */
@Injectable({ providedIn: 'root' })
export class AttackRollService {
  private readonly dice = inject(DiceRollerService);
  private readonly checks = inject(CheckRollService);
  private readonly requests = inject(DamageRequestService);
  private readonly rulesService = inject(RulesService);
  private readonly schemas = inject(EnemySchemaService);
  private readonly toast = inject(ToastService);

  private readonly states = signal<ReadonlyMap<string, AttackState>>(new Map());
  private readonly working = signal(false);
  /** A roll is being stored; blocks double clicks. */
  readonly busy = this.working.asReadonly();
  /** The answers to sent damage, by attacker. */
  private readonly answers = new Map<string, Subscription>();

  constructor() {
    inject(AuthService).user$.pipe(
      map(user => user?.id ?? null),
      distinctUntilChanged(),
      skip(1),
    ).subscribe(() => {
      this.answers.forEach(answer => answer.unsubscribe());
      this.answers.clear();
      this.states.set(new Map());
    });
  }

  state(key: string): AttackState {
    return this.states().get(key) ?? EMPTY;
  }

  async check(attacker: Attacker, attack: Stats, kind: CheckKind): Promise<void> {
    await this.work(FAILED, async () => {
      const weapon = nameOf(attack);
      const value = Number(attack[kind === 'attack' ? 'at' : 'pa']);
      const modifier = this.checks.modifier();
      const [rules, hitLocations] = await Promise.all([this.schemas.getCombatRollRules(), this.hitLocations()]);
      // Stored in the old sense, where a positive modifier is harder.
      const { id, roll } = await this.dice.rollCheck(kind, attacker.combatantId, weapon, value, -modifier);
      this.checks.setModifier(0);
      const result = checkResult(kind, roll, value, -modifier, rules);
      const rule = result.special === 'critical' ? rules.critical : rules.fumble;
      const zone = kind === 'attack' && result.success ? hitLocations[String(Math.ceil(Math.random() * 20))] ?? null : null;
      const check: AttackCheck = {
        rollId: id, kind, modifier, result, rules, zone,
        name: `${kind === 'attack' ? 'AT' : 'PA'} ${weapon}`,
        outcome: result.label ?? (result.success ? 'Gelungen' : 'Misslungen'),
        needsConfirmation: !!result.special && !!rule.confirm,
      };
      this.update(attacker.key, { check });
      this.show(check, roll);
      // The roll counts even if its zone cannot be stored.
      if (zone) await this.dice.setHitLocation(id, zone).catch(error => console.error('Storing the hit zone failed', error));
    });
  }

  /** The second d20 that decides whether a critical or fumble counts. */
  async confirm(key: string): Promise<void> {
    const check = this.state(key).check;
    if (!check?.needsConfirmation) return;
    await this.work(FAILED, async () => {
      const roll = await this.dice.rollConfirmation(check.rollId);
      const confirmed = { ...check, needsConfirmation: false, outcome: confirmResult(check.result, roll, check.rules).label };
      if (this.state(key).check?.rollId === check.rollId) this.update(key, { check: confirmed });
      this.show(confirmed, roll);
    });
  }

  async damage(attacker: Attacker, attack: Stats, bonus: number): Promise<boolean> {
    return this.work(FAILED, async () => {
      const name = nameOf(attack);
      const { id, total } = await this.dice.rollWeaponDamage(attacker.combatantId, name, String(attack['tp']), bonus);
      this.stopAnswer(attacker.key);
      this.update(attacker.key, { damage: { rollId: id, name, total, status: null, applied: null, targetName: null } });
      this.showResult(`TP ${name}`, bonus, total, `${total} TP`, true);
    });
  }

  /**
   * Deals the last damage to a target. A player's waits for the GM; the GM's
   * (`apply`) is taken off at once, less the target's armor.
   */
  async dealTo(key: string, target: Combatant, targetName: string, apply: boolean): Promise<void> {
    const damage = this.state(key).damage;
    if (!damage || damage.status) return;
    await this.work('Der Schaden konnte nicht gesendet werden.', async () => {
      if (!await this.requests.send(damage.rollId, target.id)) throw new Error('The damage request was not stored');
      const sent: AttackDamage = { ...damage, status: 'pending', targetName };
      this.update(key, { damage: sent });
      if (apply) {
        const points = proposedDamage(damage.total, armorOf(target));
        const error = await this.requests.apply(damage.rollId, points);
        if (!error) {
          this.update(key, { damage: { ...sent, status: 'applied', applied: points } });
          return;
        }
        // It stays a request, which the GM can still apply or reject.
        this.toast.show('Der Schaden wurde nicht abgezogen und steht bei den Schadensanfragen.');
      }
      this.awaitAnswer(key, damage.rollId);
    });
  }

  private awaitAnswer(key: string, rollId: string): void {
    this.stopAnswer(key);
    this.answers.set(key, this.requests.watchRoll(rollId).subscribe(roll => {
      const damage = this.state(key).damage;
      if (damage?.rollId !== rollId || !roll?.damageStatus || roll.damageStatus === 'pending') return;
      this.update(key, { damage: { ...damage, status: roll.damageStatus, applied: roll.damageApplied ?? null } });
      // Not at once: a cached answer arrives before subscribe() has returned.
      queueMicrotask(() => this.stopAnswer(key));
    }));
  }

  private stopAnswer(key: string): void {
    this.answers.get(key)?.unsubscribe();
    this.answers.delete(key);
  }

  private async hitLocations(): Promise<Record<string, string>> {
    try {
      return (await this.rulesService.getRulesConfig())?.hitLocations ?? {};
    } catch {
      return {};
    }
  }

  private update(key: string, change: Partial<AttackState>): void {
    this.states.update(states => new Map(states).set(key, { ...(states.get(key) ?? EMPTY), ...change }));
  }

  private show(check: AttackCheck, die: number): void {
    const outcome = [
      check.outcome + (check.needsConfirmation ? ', noch nicht bestätigt' : ''),
      check.zone,
    ].filter(Boolean).join(' · ');
    this.showResult(check.name, check.modifier, die, outcome, check.result.success);
  }

  private showResult(name: string, modifier: number, die: number, outcome: string, success: boolean): void {
    const title = [name, formatModifier(modifier)].filter(Boolean).join(' ');
    this.checks.showResult({ name, title, modifier, dice: [die], outcome, success, text: [title, die, outcome].join(' · ') });
  }

  /** Runs one action at a time; false when it failed or another one was running. */
  private async work(failure: string, action: () => Promise<void>): Promise<boolean> {
    if (this.working()) return false;
    this.working.set(true);
    try {
      await action();
      return true;
    } catch (error) {
      console.error(error);
      this.toast.show(failure);
      return false;
    } finally {
      this.working.set(false);
    }
  }
}

function nameOf(attack: Stats): string {
  return String(attack['name'] || 'Waffe');
}
