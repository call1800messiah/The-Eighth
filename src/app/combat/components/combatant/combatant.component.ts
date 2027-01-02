import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import type { Stats } from '@the-eighth/stat-blocks';

import { AuthService } from '../../../core/services/auth.service';
import { PanelService } from '../../../core/services/panel.service';
import { ToastService } from '../../../core/services/toast.service';
import { IconComponent } from '../../../shared/icon/icon.component';
import type { CombatState } from '../../../shared/models/combat-state';
import { UiEnergyStripComponent, type EnergyChange } from '../../../shared/ui/energy-strip/energy-strip.component';
import { UiValueButtonComponent } from '../../../shared/ui/value-button/value-button.component';
import { attacksOf } from '../../attack-rolls';
import { canPlay, combatantName, healthOf, isFoe, isYours, kindLabel, portraitOf, seesEnergies } from '../../combatant-view';
import { UserService } from '../../../core/services/user.service';
import { modifierText, sameWound, stateRows, sumText } from '../../state-modifiers';
import { DEFAULT_THRESHOLDS } from '../../health';
import { initials } from '../../map/geometry';
import type { Combatant } from '../../models/combatant';
import { AttackRollService, attackerOf } from '../../services/attack-roll.service';
import { CombatService } from '../../services/combat.service';
import { EditCombatantStatsComponent } from '../edit-combatant-stats/edit-combatant-stats.component';
import { FocusOnInitDirective } from '../../../shared/directives/focus-on-init.directive';

const FAILED = 'Änderung ist fehlgeschlagen.';

/**
 * One combatant in the fight: portrait, initiative, energies (or the rough
 * state), states with their modifiers and, for the GM, an enemy's attacks.
 * Everything that changes during a fight is edited on the card.
 * docs/design/components/CombatantCard.
 */
@Component({
  selector: 'app-combatant',
  imports: [FocusOnInitDirective, IconComponent, NgTemplateOutlet, UiEnergyStripComponent, UiValueButtonComponent],
  templateUrl: './combatant.component.html',
  styleUrl: './combatant.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '(document:click)': 'menuOpen.set(false)' },
})
export class CombatantComponent {
  private readonly combat = inject(CombatService);
  private readonly panel = inject(PanelService);
  private readonly toast = inject(ToastService);
  protected readonly rolls = inject(AttackRollService);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  /** For the owner's name on other players' characters. */
  private readonly users = toSignal(inject(UserService).getUsers(), { initialValue: [] });

  readonly combatant = input.required<Combatant>();
  readonly now = input(false);
  /** The library image of an enemy (GM only). */
  readonly image = input<string | null>(null);
  readonly thresholds = input<number[]>([...DEFAULT_THRESHOLDS]);
  /** Every state of the rules, for "+ Zustand". */
  readonly allStates = input<CombatState[]>([]);
  /** The name was clicked, or damage was rolled and needs a target. */
  readonly opened = output<void>();

  protected readonly editing = signal<'initiative' | 'name' | 'state' | 'remove' | null>(null);
  protected readonly menuOpen = signal(false);

  protected readonly isGM = computed(() => !!this.user()?.isGM);
  protected readonly name = computed(() => combatantName(this.user(), this.combatant()));
  protected readonly initials = computed(() => initials(this.name()));
  protected readonly portrait = computed(() => portraitOf(this.combatant()) ?? this.image());
  protected readonly kind = computed(() => kindLabel(this.user(), this.combatant(), this.users()));
  protected readonly own = computed(() => isYours(this.user(), this.combatant()));
  protected readonly foe = computed(() => isFoe(this.combatant()));
  protected readonly canChange = computed(() => canPlay(this.user(), this.combatant()));
  protected readonly numbers = computed(() => seesEnergies(this.user(), this.combatant()));
  protected readonly health = computed(() => this.numbers() ? null : healthOf(this.combatant(), this.thresholds()));
  private readonly rows = computed(() => stateRows(this.combatant().states));
  protected readonly states = computed(() => this.rows().map(row => ({ ...row, text: modifierText(row.modifiers) })));
  protected readonly sum = computed(() => sumText(this.rows()));
  protected readonly addable = computed(() => {
    const present = new Set(this.rows().map(row => row.name));
    return this.allStates().filter(state => !present.has(state.name)).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  });
  protected readonly attacks = computed(() => this.isGM() && this.foe() ? attacksOf(this.combatant()) : []);

  protected async changeEnergy(change: EnergyChange): Promise<void> {
    if (change.current === undefined) return;
    await this.save(this.combat.changeEnergy(this.combatant(), change.type, change.current));
  }

  protected async saveInitiative(value: string, down: boolean): Promise<void> {
    const initiative = Number(value);
    if (value.trim() === '' || !Number.isInteger(initiative)) return;
    if (await this.save(this.combat.setInitiative(this.combatant().id, initiative, !down))) this.editing.set(null);
  }

  protected async rename(value: string): Promise<void> {
    const name = value.trim();
    if (name && await this.save(this.combat.store({ name }, this.combatant().id))) this.editing.set(null);
  }

  protected async addState(name: string): Promise<void> {
    if (!name) return;
    const names = [...new Set((this.combatant().states ?? []).map(state => state.name))];
    if (!names.includes(name) && !await this.save(this.combat.addState(this.combatant().id, name))) return;
    this.editing.set(null);
    // A wound has one level: the chosen one replaces the others.
    await this.removeStates(names.filter(other => other !== name && sameWound(other, name)));
  }

  /** Every stored state behind a line: all levels of a wound. */
  protected async removeStates(names: string[]): Promise<void> {
    const id = this.combatant().id;
    if (names.length) await this.save(Promise.all(names.map(name => this.combat.removeState(id, name))).then(all => all.every(Boolean)));
  }

  protected remove(): void {
    void this.save(this.combat.removeCombatant(this.combatant().id));
  }

  protected editStats(): void {
    this.panel.openForm(`Werte: ${this.name()}`, EditCombatantStatsComponent, this.combatant());
  }

  protected check(attack: Stats, kind: 'attack' | 'parry'): void {
    void this.rolls.check(attackerOf(this.combatant()), attack, kind);
  }

  protected async damage(attack: Stats): Promise<void> {
    // The panel offers the targets.
    if (await this.rolls.damage(attackerOf(this.combatant()), attack, 0)) this.opened.emit();
  }

  protected value(attack: Stats, key: string): string | null {
    const value = attack[key];
    return value === undefined || value === null || value === '' ? null : String(value);
  }

  protected toggleMenu(event: Event): void {
    event.stopPropagation();
    this.menuOpen.update(open => !open);
  }

  /** Escape closes what is open here, not the panel beside it. */
  protected escape(event: Event): void {
    if (!this.menuOpen() && !this.editing()) return;
    event.preventDefault();
    this.menuOpen.set(false);
    this.editing.set(null);
  }

  private async save(change: Promise<boolean>): Promise<boolean> {
    const ok = await change;
    if (!ok) this.toast.show(FAILED);
    return ok;
  }
}
