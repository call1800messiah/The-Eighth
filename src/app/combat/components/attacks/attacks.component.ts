import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import type { Stats } from '@the-eighth/stat-blocks';

import { AuthService } from '../../../core/services/auth.service';
import { UiStepperComponent } from '../../../shared/ui/stepper/stepper.component';
import { UiValueButtonComponent } from '../../../shared/ui/value-button/value-button.component';
import { combatantName } from '../../combatant-view';
import type { Combatant } from '../../models/combatant';
import { AttackRollService, type Attacker } from '../../services/attack-roll.service';
import { CombatService } from '../../services/combat.service';
import { DamageRequestService } from '../../services/damage-request.service';

/**
 * A fighter's attacks: AT, PA and TP to tap, the last check with its
 * confirmation and hit zone, and whom the last damage goes to. Used by the
 * combatant panel, the Held panel and the person's Kampf tab. The roll
 * modifier is the page's (ui-roll-modifier).
 */
@Component({
  selector: 'app-attacks',
  imports: [UiStepperComponent, UiValueButtonComponent],
  templateUrl: './attacks.component.html',
  styleUrl: './attacks.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AttacksComponent {
  private readonly requests = inject(DamageRequestService);
  protected readonly rolls = inject(AttackRollService);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  private readonly combatants = toSignal(inject(CombatService).getCombatants(), { initialValue: [] as Combatant[] });

  readonly attacks = input.required<Stats[]>();
  /** One of the two: a person (in the fight or not) or a combatant. */
  readonly personId = input<string>();
  readonly combatantId = input<string>();

  protected readonly bonus = signal(0);
  protected readonly isGM = computed(() => !!this.user()?.isGM);
  private readonly fighter = computed(() => this.combatants().find(c =>
    this.combatantId() ? c.id === this.combatantId() : c.person?.id === this.personId()) ?? null);
  private readonly attacker = computed<Attacker>(() => {
    const fighter = this.fighter();
    return {
      key: fighter?.person?.id ?? this.personId() ?? this.combatantId() ?? '',
      combatantId: fighter?.id ?? this.combatantId() ?? null,
    };
  });
  protected readonly state = computed(() => this.rolls.state(this.attacker().key));
  /** Only a fighter can deal damage to another one. */
  protected readonly targets = computed(() => {
    const fighter = this.fighter();
    return fighter
      ? this.requests.targetsFor(fighter, this.combatants()).map(combatant => ({ combatant, name: combatantName(this.user(), combatant) }))
      : [];
  });

  protected check(attack: Stats, kind: 'attack' | 'parry'): void {
    void this.rolls.check(this.attacker(), attack, kind);
  }

  protected async damage(attack: Stats): Promise<void> {
    if (await this.rolls.damage(this.attacker(), attack, this.bonus())) this.bonus.set(0);
  }

  protected confirm(): void {
    void this.rolls.confirm(this.attacker().key);
  }

  protected dealTo(target: { combatant: Combatant; name: string }): void {
    void this.rolls.dealTo(this.attacker().key, target.combatant, target.name, this.isGM());
  }

  protected value(attack: Stats, key: string): string | null {
    const value = attack[key];
    return value === undefined || value === null || value === '' ? null : String(value);
  }
}
