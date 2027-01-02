import { BreakpointObserver } from '@angular/cdk/layout';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { from, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PanelService } from '../../../core/services/panel.service';
import { ToastService } from '../../../core/services/toast.service';
import type { Enemy } from '../../../enemies/models/enemy';
import { EnemyService } from '../../../enemies/services/enemy.service';
import { RulesService } from '../../../rules/services/rules.service';
import { IconComponent } from '../../../shared/icon/icon.component';
import { UiRollModifierComponent } from '../../../shared/ui/roll-modifier/roll-modifier.component';
import { combatantName, isYours } from '../../combatant-view';
import { attacksOf } from '../../attack-rolls';
import { DEFAULT_THRESHOLDS } from '../../health';
import type { Combatant } from '../../models/combatant';
import { CombatService } from '../../services/combat.service';
import { AddCombatantsComponent } from '../add-combatants/add-combatants.component';
import { AttacksComponent } from '../attacks/attacks.component';
import { CombatMapComponent } from '../combat-map/combat-map.component';
import { CombatantComponent } from '../combatant/combatant.component';
import { CombatantPanelComponent } from '../combatant-panel/combatant-panel.component';
import { DamageRequestsComponent } from '../damage-requests/damage-requests.component';
import { InitiativeOrderComponent } from '../initiative-order/initiative-order.component';
import { TurnBarComponent } from '../turn-bar/turn-bar.component';

const SHOW_MAP = 'combat-show-map';
/** Below $bp-desktop in src/scss/_breakpoints.scss. */
const COMPACT = '(max-width: 68.74em)';

/** The running fight: turn bar, damage requests, and the combatants as cards or on the map. */
@Component({
  selector: 'app-overview',
  imports: [
    AttacksComponent, CombatMapComponent, CombatantComponent, DamageRequestsComponent, IconComponent,
    InitiativeOrderComponent, TurnBarComponent, UiRollModifierComponent,
  ],
  templateUrl: './overview.component.html',
  styleUrl: './overview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.fill]': 'fillsPane()' },
})
export class OverviewComponent {
  private readonly combat = inject(CombatService);
  private readonly panel = inject(PanelService);
  private readonly schemas = inject(EnemySchemaService);
  private readonly toast = inject(ToastService);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });

  private readonly loadedCombatants = toSignal(this.combat.getCombatants());
  protected readonly combatants = computed(() => this.loadedCombatants() ?? []);
  protected readonly loaded = computed(() => this.loadedCombatants() !== undefined);
  protected readonly session = toSignal(this.combat.getSession(), { initialValue: null });
  protected readonly thresholds = toSignal(from(this.schemas.getHealthThresholds()), { initialValue: [...DEFAULT_THRESHOLDS] });
  protected readonly states = toSignal(from(inject(RulesService).getRulesConfig()).pipe(
    map(config => config?.states ?? []),
    catchError(() => of([])),
  ), { initialValue: [] });
  private readonly enemies = toSignal(inject(EnemyService).getEnemies(), { initialValue: [] as Enemy[] });
  private readonly compact = toSignal(inject(BreakpointObserver).observe(COMPACT).pipe(map(state => state.matches)), { initialValue: false });

  protected readonly showMap = signal(localStorage.getItem(SHOW_MAP) === 'true');
  protected readonly isGM = computed(() => !!this.user()?.isGM);
  /** The players' map takes the height the pane has left, so the page does not scroll. */
  protected readonly fillsPane = computed(() => this.showMap() && !this.isGM());
  /** Portraits of library enemies, which only the GM may see. */
  protected readonly images = computed<ReadonlyMap<string, string>>(() => new Map(this.enemies()
    .filter(enemy => enemy.image).map(enemy => [enemy.id, enemy.image] as [string, string])));

  /** Players on small screens: their own characters large, everybody as a short list below. */
  protected readonly ownFirst = computed(() => this.compact() && !this.isGM());
  protected readonly cardsLabel = computed(() => this.ownFirst() ? 'Reihenfolge' : 'Karten');
  protected readonly own = computed(() => this.combatants().filter(combatant => isYours(this.user(), combatant)));
  protected readonly cards = computed(() => this.ownFirst() ? this.own() : this.combatants());

  constructor() {
    inject(NavigationService).setPageLabel('Kampf');
  }

  protected setShowMap(show: boolean): void {
    this.showMap.set(show);
    localStorage.setItem(SHOW_MAP, String(show));
  }

  protected imageOf(combatant: Combatant): string | null {
    return this.images().get(combatant.enemyId ?? '') ?? null;
  }

  protected attacks(combatant: Combatant) {
    return attacksOf(combatant);
  }

  protected open(combatant: Combatant): void {
    this.show(combatantName(this.user(), combatant), CombatantPanelComponent, { combatantId: combatant.id });
  }

  protected add(): void {
    this.show('Zum Kampf hinzufügen', AddCombatantsComponent, {});
  }

  private show(title: string, component: Parameters<PanelService['openView']>[1], props: unknown): void {
    if (!this.panel.openView(title, component, props)) {
      this.toast.show('Erst das Formular speichern oder abbrechen.');
    }
  }
}
