import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import type { Stats } from '@the-eighth/stat-blocks';

import type { PopoverChild } from '../../../shared';
import type { Combatant } from '../../models/combatant';
import { attacksOf, checkResult, confirmResult, DEFAULT_COMBAT_ROLL_RULES } from '../../attack-rolls';
import type { CheckKind, CheckResult, CombatRollRules } from '../../attack-rolls';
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
export class AttackRollComponent implements OnInit, PopoverChild {
  private dice = inject(DiceRollerService);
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
  outcomes: Record<string, AttackOutcome> = {};
  damage: Record<string, number> = {};

  private rules: CombatRollRules = DEFAULT_COMBAT_ROLL_RULES;
  private hitLocations: Record<string, string> = {};

  ngOnInit(): void {
    void this.enemySchema.getCombatRollRules().then(rules => { this.rules = rules; });
    void this.rulesService.getRulesConfig().then(config => {
      this.hitLocations = config?.hitLocations ?? {};
    });
  }


  get attacks(): Stats[] {
    return this.props?.combatant ? attacksOf(this.props.combatant) : [];
  }


  async check(attack: Stats, kind: CheckKind) {
    const value = Number(attack[kind === 'attack' ? 'at' : 'pa']);
    const name = String(attack['name'] ?? '');
    const key = String(attack['id']);
    this.error = null;
    try {
      const { id, roll } = await this.dice.rollCheck(kind, this.props.combatant.id, name, value, this.difficulty);
      const result = checkResult(kind, roll, value, this.difficulty, this.rules);
      const rule = result.special === 'critical' ? this.rules.critical : this.rules.fumble;
      const outcome: AttackOutcome = {
        kind, rollId: id, result,
        needsConfirmation: !!result.special && !!rule.confirm,
      };
      if (kind === 'attack' && result.success && Object.keys(this.hitLocations).length) {
        const zone = this.hitLocations[String(Math.ceil(Math.random() * 20))];
        if (zone) {
          await this.dice.setHitLocation(id, zone);
          outcome.zone = zone;
        }
      }
      this.outcomes[key] = outcome;
    } catch {
      this.error = 'Wurf konnte nicht gespeichert werden.';
    }
    this.cdr.markForCheck();
  }


  async confirm(attack: Stats) {
    const outcome = this.outcomes[String(attack['id'])];
    if (!outcome) return;
    this.error = null;
    try {
      const roll = await this.dice.rollConfirmation(outcome.rollId);
      outcome.confirmation = confirmResult(outcome.result, roll, this.rules).label;
      outcome.needsConfirmation = false;
    } catch {
      this.error = 'Wurf konnte nicht gespeichert werden.';
    }
    this.cdr.markForCheck();
  }


  async rollDamage(attack: Stats) {
    this.error = null;
    try {
      const { total } = await this.dice.rollWeaponDamage(
        this.props.combatant.id, String(attack['name'] ?? ''), String(attack['tp']), this.damageModifier,
      );
      this.damage[String(attack['id'])] = total;
    } catch {
      this.error = 'Wurf konnte nicht gespeichert werden.';
    }
    this.cdr.markForCheck();
  }


  has(attack: Stats, field: string): boolean {
    const value = attack[field];
    return value !== undefined && value !== null && value !== '';
  }
}
