import { Component, Input, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { BehaviorSubject, combineLatest, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { DiceRollerService } from '../../services/dice-roller.service';
import { UserService } from '../../../core/services/user.service';
import { User } from '../../../core/models/user';
import { UtilService } from '../../../core/services/util.service';
import { DEFAULT_COMBAT_ROLL_RULES, type CombatRollRules } from '../../../combat/attack-rolls';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { AuthService } from '../../../core/services/auth.service';
import { rollEntry, type RollEntry } from '../../roll-entry';

export interface RollRow {
  id: string;
  user: string;
  created: Date;
  own: boolean;
  entry: RollEntry;
}

/** The Würfe tool: everyone's recent rolls, newest first, your own marked. */
@Component({
  selector: 'app-recent-rolls',
  templateUrl: './recent-rolls.component.html',
  styleUrls: ['./recent-rolls.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class RecentRollsComponent implements OnInit {
  private auth = inject(AuthService);
  private dice = inject(DiceRollerService);
  private enemySchema = inject(EnemySchemaService);
  private userService = inject(UserService);

  @Input() amount = 100;
  rolls$: Observable<RollRow[]>;
  private readonly combatRules$ = new BehaviorSubject<CombatRollRules>(DEFAULT_COMBAT_ROLL_RULES);

  ngOnInit(): void {
    this.enemySchema.getCombatRollRules()
      .then(rules => this.combatRules$.next(rules))
      .catch(error => console.error(error));
    this.rolls$ = combineLatest([
      this.dice.getRecentRolls(this.amount),
      this.userService.getUsers(),
      this.auth.user$,
      this.combatRules$,
    ]).pipe(
      map(([rolls, users, user, combatRules]) => {
        const context = {
          combatRules,
          skillPointsLeft: (roll: any) => this.dice.validateSkillCheck(roll),
          skill5PointsLeft: (roll: any) => this.dice.validateSkill5Check(roll),
        };
        return [...rolls].sort(UtilService.orderByCreated).map((roll: any) => ({
          id: roll.id,
          user: users.find((entry: User) => entry.id === roll.owner)?.name ?? 'Irgendwer',
          created: roll.created,
          own: !!user && roll.owner === user.id,
          entry: rollEntry(roll, context),
        }));
      }),
    );
  }
}
