import { Component, Input, OnInit, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { combineLatest, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { DiceRollerService } from '../../services/dice-roller.service';
import { UserService } from '../../../core/services/user.service';
import { User } from '../../../core/models/user';
import { UtilService } from '../../../core/services/util.service';
import { CheckRoll, SkillRoll } from '../../models/roll';
import { checkResult, DEFAULT_COMBAT_ROLL_RULES, type CombatRollRules } from '../../../combat/attack-rolls';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { AuthService } from '../../../core/services/auth.service';



@Component({
  selector: 'app-recent-rolls',
  templateUrl: './recent-rolls.component.html',
  styleUrls: ['./recent-rolls.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class RecentRollsComponent implements OnInit {
  private auth = inject(AuthService);
  private dice = inject(DiceRollerService);
  private enemySchema = inject(EnemySchemaService);
  private cdr = inject(ChangeDetectorRef);
  private userService = inject(UserService);

  @Input() amount = 100;
  rolls$: Observable<any>;
  userId: string;
  private combatRules: CombatRollRules = DEFAULT_COMBAT_ROLL_RULES;

  constructor() {
    this.userId = this.auth.user.id;
  }

  ngOnInit(): void {
    this.enemySchema.getCombatRollRules().then(rules => {
      this.combatRules = rules;
      this.cdr.markForCheck();
    }).catch(error => console.error(error));
    this.rolls$ = combineLatest([
      this.dice.getRecentRolls(this.amount),
      this.userService.getUsers(),
    ]).pipe(
      map(this.transformRolls),
    );
  }



  total(rolls: number[], modifier: number = 0) {
    return rolls.reduce((total, roll) => total + roll, 0) + modifier;
  }


  /** "AT"/"PA" and the result of an attack or parry, by the tenant's crit and fumble rules. */
  checkLabel(roll: CheckRoll & { type: string }): { short: string; outcome: string } {
    const kind = roll.type === 'parry' ? 'parry' : 'attack';
    const result = checkResult(kind, roll.roll, roll.attribute, roll.modifier, this.combatRules);
    return { short: kind === 'parry' ? 'PA' : 'AT', outcome: result.success ? 'Erfolg' : 'Misserfolg' };
  }


  validateSkillCheck(roll: SkillRoll): number {
    return this.dice.validateSkillCheck(roll);
  }


  validateSkill5Check(roll: SkillRoll): number {
    return this.dice.validateSkill5Check(roll);
  }


  getSkillCheckResultType(roll): number {
    const special = roll.rolls.reduce((count, r) => {
      if (r === 1) {
        count[0]++;
      }
      if (r === 20) {
        count[1]++;
      }
      return count;
    }, [0, 0]);
    return special[0] >= 2 ? 1 : (special[1] >= 2 ? -1 : 0);
  }



  private transformRolls(data: any[]): any[] {
    const [rolls, users] = data;
    return rolls.map((roll) => {
      const userData = users.find((user: User) => user.id === roll.owner);

      return {
        ...roll,
        user: userData ? userData.name : 'Irgendwer',
      };
    }).sort(UtilService.orderByCreated);
  }
}
