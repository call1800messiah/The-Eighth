import { ChangeDetectionStrategy, Component, EventEmitter, Output, computed, effect, inject, input } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { from, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import type { EnemySchema } from '@the-eighth/stat-blocks';

import { AuthService } from '../../../core/services/auth.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { PanelService } from '../../../core/services/panel.service';
import { ToastService } from '../../../core/services/toast.service';
import { EnemyService } from '../../../enemies/services/enemy.service';
import type { Enemy } from '../../../enemies/models/enemy';
import { PeopleModule } from '../../../people/people.module';
import { RulesService } from '../../../rules/services/rules.service';
import { CheckRollService } from '../../../shared/services/check-roll.service';
import { SharedModule } from '../../../shared/shared.module';
import type { EnergyChange } from '../../../shared/ui/energy-strip/energy-strip.component';
import { attacksOf } from '../../attack-rolls';
import { canPlay, combatantName, healthOf, kindLabel, portraitOf, seesEnergies, statsOf } from '../../combatant-view';
import { modifierText, stateRows, sumText } from '../../state-modifiers';
import { DEFAULT_THRESHOLDS, POOL_ATTRIBUTES } from '../../health';
import type { Combatant } from '../../models/combatant';
import { CombatService } from '../../services/combat.service';
import { AttacksComponent } from '../attacks/attacks.component';
import { UserService } from '../../../core/services/user.service';

/**
 * A combatant in the right panel. The GM (and a character's owner) rolls
 * from here; everybody else sees no more than on the card.
 */
@Component({
  selector: 'app-combatant-panel',
  imports: [AttacksComponent, PeopleModule, RouterLink, SharedModule],
  templateUrl: './combatant-panel.component.html',
  styleUrl: './combatant-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CombatantPanelComponent {
  private readonly combat = inject(CombatService);
  private readonly panel = inject(PanelService);
  private readonly toast = inject(ToastService);
  private readonly checks = inject(CheckRollService);
  private readonly schemas = inject(EnemySchemaService);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  private readonly users = toSignal(inject(UserService).getUsers(), { initialValue: [] });

  readonly props = input.required<{ combatantId: string }>();
  @Output() readonly closeForm = new EventEmitter<boolean>();

  private readonly combatants = toSignal(this.combat.getCombatants());
  private readonly schemaState = toSignal(this.schemas.schema$, { initialValue: 'loading' as const });
  private readonly config = toSignal(from(inject(RulesService).getRulesConfig()).pipe(catchError(() => of(null))), { initialValue: null });
  private readonly thresholds = toSignal(from(this.schemas.getHealthThresholds()), { initialValue: [...DEFAULT_THRESHOLDS] });
  private readonly enemies = toSignal(inject(EnemyService).getEnemies(), { initialValue: [] as Enemy[] });

  protected readonly combatant = computed(() => this.combatants()?.find(c => c.id === this.props().combatantId) ?? null);
  protected readonly loaded = computed(() => this.combatants() !== undefined);

  /** Everything the template shows about the combatant, for this viewer. */
  protected readonly view = computed(() => {
    const combatant = this.combatant();
    if (!combatant) return null;
    const user = this.user();
    const numbers = seesEnergies(user, combatant);
    const rows = stateRows(combatant.states);
    const enemy = this.enemies().find(e => e.id === combatant.enemyId) ?? null;
    return {
      combatant,
      enemy,
      name: combatantName(user, combatant),
      kind: kindLabel(user, combatant, this.users()),
      image: portraitOf(combatant) ?? enemy?.image ?? null,
      canPlay: canPlay(user, combatant),
      numbers,
      health: numbers ? null : healthOf(combatant, this.thresholds()),
      states: rows.map(row => ({ name: row.name, modifiers: modifierText(row.modifiers) })),
      sum: sumText(rows),
      attacks: canPlay(user, combatant) ? attacksOf(combatant) : [],
      stats: statsOf(user, combatant),
    };
  });

  /** An enemy's main attributes, which roll when tapped. */
  protected readonly tiles = computed(() => {
    const combatant = this.combatant();
    const stats = combatant?.person ? null : statsOf(this.user(), combatant ?? {} as Combatant);
    if (!stats) return [];
    return (this.config()?.allowedAttributes ?? [])
      .filter(definition => definition.group === 'main' && typeof stats[definition.shortCode] === 'number')
      .sort((a, b) => a.order - b.order)
      .map(definition => ({ code: definition.shortCode, name: definition.name, value: stats[definition.shortCode] as number }));
  });

  /** The stat block without what is already shown above it. */
  protected readonly rest = computed<EnemySchema | null>(() => {
    const schema = this.schemaState();
    if (!schema || typeof schema === 'string') return null;
    const shown = new Set<string>(['attacks', ...POOL_ATTRIBUTES, ...this.tiles().map(tile => tile.code)]);
    return { ...schema, fields: schema.fields.filter(field => !shown.has(field.key)) };
  });
  protected readonly restStats = computed(() => {
    const stats = this.view()?.stats;
    const schema = this.schemaState();
    if (!stats || !schema || typeof schema === 'string') return null;
    // Keys left out of the schema on purpose would otherwise show as "Sonstiges".
    const kept = new Set(this.rest()?.fields.map(field => field.key));
    const known = new Set(schema.fields.map(field => field.key));
    const rest = Object.fromEntries(Object.entries(stats).filter(([key]) => kept.has(key) || !known.has(key)));
    return Object.keys(rest).length ? rest : null;
  });

  constructor() {
    // Taken out of the fight while it is open: nothing left to show.
    effect(() => {
      if (this.loaded() && !this.combatant()) this.closeForm.emit(false);
    });
  }

  protected rollAttribute(tile: { name: string; value: number }): void {
    this.checks.rollAttribute(tile.name, tile.value);
  }

  protected async changeEnergy(combatant: Combatant, change: EnergyChange): Promise<void> {
    if (change.current === undefined) return;
    if (!await this.combat.changeEnergy(combatant, change.type, change.current)) this.toast.show('Änderung ist fehlgeschlagen.');
  }

  protected leave(): void {
    this.panel.closeUnlessDocked();
  }
}
