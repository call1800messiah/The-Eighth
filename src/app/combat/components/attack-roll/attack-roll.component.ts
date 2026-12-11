import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, OnInit, Output, inject } from '@angular/core';
import type { Subscription } from 'rxjs';
import type { Stats } from '@the-eighth/stat-blocks';

import type { PopoverChild } from '../../../shared';
import type { Combatant } from '../../models/combatant';
import { attacksOf, checkResult, confirmResult, DEFAULT_COMBAT_ROLL_RULES } from '../../attack-rolls';
import type { CheckKind, CheckResult, CombatRollRules } from '../../attack-rolls';
import { DamageRequestService } from '../../services/damage-request.service';
import { DiceRollerService } from '../../../dice/services/dice-roller.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { RulesService } from '../../../rules/services/rules.service';

/** The outcome shown under one attack. */
export interface AttackOutcome {
  kind: CheckKind;
  rollId: string;
  result: CheckResult;
  /** Set once the roll needs and has had a confirmation. */
  confirmation?: string;
  zone?: string;
  /** A roll that is still open for confirmation. */
  needsConfirmation: boolean;
}

@Component({
  selector: 'app-attack-roll',
  templateUrl: './attack-roll.component.html',
  styleUrls: ['./attack-roll.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class AttackRollComponent implements OnInit, OnDestroy, PopoverChild {
  private dice = inject(DiceRollerService);
  private requests = inject(DamageRequestService);
  private enemySchema = inject(EnemySchemaService);
  private rulesService = inject(RulesService);
  private cdr = inject(ChangeDetectorRef);

  @Input() props: { combatant: Combatant; combatants: Combatant[] };
  @Output() dismissPopover = new EventEmitter<boolean>();

  /** Erschwernis for AT/PA: positive makes the check harder. */
  difficulty = 0;
  /** TP ±: positive means more damage. */
  damageModifier = 0;
  error: string | null = null;
  /** True while a roll is being written; blocks double clicks. */
  busy = false;
  outcomes: Record<string, AttackOutcome> = {};
  damage: Record<string, number> = {};
  /** The stored damage roll per attack, for sending it. */
  damageRollIds: Record<string, string> = {};
  /** The answer to a sent request per attack. */
  requestStatus: Record<string, { status: 'pending' | 'applied' | 'rejected'; applied: number | null }> = {};
  /** Set per attack when sending its damage request failed. */
  sendError: Record<string, boolean> = {};
  private watches: Record<string, Subscription> = {};

  private rules: CombatRollRules = DEFAULT_COMBAT_ROLL_RULES;
  private hitLocations: Record<string, string> = {};

  ngOnInit(): void {
    void this.enemySchema.getCombatRollRules().then(rules => { this.rules = rules; });
    void this.rulesService.getRulesConfig().then(config => {
      this.hitLocations = config?.hitLocations ?? {};
    });
  }


  ngOnDestroy(): void {
    Object.values(this.watches).forEach(w => w.unsubscribe());
  }


  get targets(): Combatant[] {
    return this.props?.combatant ? this.requests.targetsFor(this.props.combatant, this.props.combatants ?? []) : [];
  }


  get attacks(): Stats[] {
    return this.props?.combatant ? attacksOf(this.props.combatant) : [];
  }


  keyOf(attack: Stats): string {
    return String(attack['id']);
  }


  async check(attack: Stats, kind: CheckKind) {
    if (this.busy) return;
    const value = Number(attack[kind === 'attack' ? 'at' : 'pa']);
    const name = String(attack['name'] ?? '');
    const key = this.keyOf(attack);
    const modifier = Number(this.difficulty) || 0;
    this.busy = true;
    this.error = null;
    try {
      const { id, roll } = await this.dice.rollCheck(kind, this.props.combatant.id, name, value, modifier);
      const result = checkResult(kind, roll, value, modifier, this.rules);
      const rule = result.special === 'critical' ? this.rules.critical : this.rules.fumble;
      const outcome: AttackOutcome = {
        kind, rollId: id, result,
        needsConfirmation: !!result.special && !!rule.confirm,
      };
      // The roll is stored now, so show it even if the zone write fails.
      this.outcomes[key] = outcome;
      if (kind === 'attack' && result.success && Object.keys(this.hitLocations).length) {
        const zone = this.hitLocations[String(Math.ceil(Math.random() * 20))];
        if (zone) {
          outcome.zone = zone;
          await this.dice.setHitLocation(id, zone);
        }
      }
    } catch {
      this.error = 'Wurf konnte nicht gespeichert werden.';
    } finally {
      this.busy = false;
    }
    this.cdr.markForCheck();
  }


  async confirm(attack: Stats) {
    const outcome = this.outcomes[this.keyOf(attack)];
    if (!outcome || this.busy) return;
    this.busy = true;
    this.error = null;
    try {
      const roll = await this.dice.rollConfirmation(outcome.rollId);
      outcome.confirmation = confirmResult(outcome.result, roll, this.rules).label;
      outcome.needsConfirmation = false;
    } catch {
      this.error = 'Wurf konnte nicht gespeichert werden.';
    } finally {
      this.busy = false;
    }
    this.cdr.markForCheck();
  }


  async rollDamage(attack: Stats) {
    if (this.busy) return;
    this.busy = true;
    this.error = null;
    try {
      const { id, total } = await this.dice.rollWeaponDamage(
        this.props.combatant.id, String(attack['name'] ?? ''), String(attack['tp']), Number(this.damageModifier) || 0,
      );
      const key = this.keyOf(attack);
      this.damage[key] = total;
      this.damageRollIds[key] = id;
      delete this.requestStatus[key];
      this.watches[key]?.unsubscribe();
      delete this.watches[key];
      this.sendError[key] = false;
    } catch {
      this.error = 'Wurf konnte nicht gespeichert werden.';
    } finally {
      this.busy = false;
    }
    this.cdr.markForCheck();
  }


  async send(attack: Stats, target: Combatant) {
    const key = this.keyOf(attack);
    const rollId = this.damageRollIds[key];
    if (!rollId || this.busy) return;
    this.busy = true;
    this.sendError[key] = false;
    try {
      if (await this.requests.send(rollId, target.id)) {
        this.requestStatus[key] = { status: 'pending', applied: null };
        this.watches[key]?.unsubscribe();
        this.watches[key] = this.requests.watchRoll(rollId).subscribe(roll => {
          // Ignore answers to a roll that a re-roll has replaced.
          if (this.damageRollIds[key] === rollId && roll?.damageStatus) {
            this.requestStatus[key] = { status: roll.damageStatus, applied: roll.damageApplied ?? null };
            this.cdr.markForCheck();
          }
        });
      } else {
        this.sendError[key] = true;
      }
    } catch {
      this.sendError[key] = true;
    } finally {
      this.busy = false;
    }
    this.cdr.markForCheck();
  }


  name(combatant: Combatant): string {
    return combatant.person?.name ?? combatant.name ?? '';
  }


  has(attack: Stats, field: string): boolean {
    const value = attack[field];
    return value !== undefined && value !== null && value !== '';
  }
}
