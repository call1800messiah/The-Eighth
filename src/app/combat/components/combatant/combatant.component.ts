import { Component, Input, ChangeDetectionStrategy, inject } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import type { Stats } from '@the-eighth/stat-blocks';
import { faChevronDown, faChevronUp, faDice, faDizzy, faUserNinja } from '@fortawesome/free-solid-svg-icons';

import type { Attribute } from '../../../shared';
import type { Combatant } from '../../models/combatant';
import { DEFAULT_THRESHOLDS, HEALTH_LABELS, healthState } from '../../health';
import type { HealthState } from '../../health';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { environment } from '../../../../environments/environment';
import { EditInitiativeComponent } from '../edit-initiative/edit-initiative.component';
import { PopoverService } from '../../../core/services/popover.service';
import { AuthService } from '../../../core/services/auth.service';
import { CombatantMenuComponent } from '../combatant-menu/combatant-menu.component';
import { EditStatesComponent } from '../edit-states/edit-states.component';
import { AttackRollComponent } from '../attack-roll/attack-roll.component';
import { attacksOf } from '../../attack-rolls';
import { CombatService } from '../../services/combat.service';



@Component({
  selector: 'app-combatant',
  templateUrl: './combatant.component.html',
  styleUrls: ['./combatant.component.scss', './combatant.component.grid.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class CombatantComponent {
  private auth = inject(AuthService);
  private popover = inject(PopoverService);
  protected enemySchema = inject(EnemySchemaService);

  private current: Combatant;
  @Input() set combatant(value: Combatant) {
    this.current = value;
    this.personAttributes$.next(value?.person?.attributes ?? []);
  }
  get combatant(): Combatant {
    return this.current;
  }
  @Input() showAsList: boolean;
  /** The session's combatants, the target list for damage rolls. */
  @Input() combatants: Combatant[] = [];
  displayAsBox: boolean;
  faChevronDown = faChevronDown;
  faChevronUp = faChevronUp;
  faDizzy = faDizzy;
  faDice = faDice;
  faUserNinja = faUserNinja;

  expanded = false;
  /** The person's attributes for the expanded block, read-only. */
  personAttributes$ = new BehaviorSubject<Attribute[]>([]);
  private thresholds: number[] = [...DEFAULT_THRESHOLDS];

  constructor() {
    this.displayAsBox = environment.tenant === 'tde5';
    void this.enemySchema.getHealthThresholds().then(thresholds => this.thresholds = thresholds);
  }


  get isGM(): boolean {
    return !!this.auth.user?.isGM;
  }


  /** Whoever may roll for this combatant: the GM, or the owner of its person. */
  get canRoll(): boolean {
    const user = this.auth.user;
    return !!user && (!!user.isGM || (!!this.combatant.person && user.id === this.combatant.person.owner));
  }


  get hasAttacks(): boolean {
    return attacksOf(this.combatant).length > 0;
  }


  rollAttacks() {
    this.popover.showPopover(
      `Angriffe ${this.combatant.person ? this.combatant.person.name : this.combatant.name}`,
      AttackRollComponent,
      { combatant: this.combatant, combatants: this.combatants },
    );
  }


  /** The stat block to expand: an enemy's copy, or an NPC's combat stats. */
  get stats(): Stats | null {
    return this.combatant.stats ?? this.combatant.person?.combatStats ?? null;
  }


  get canExpand(): boolean {
    return this.isGM && (!!this.stats || !!this.combatant.person);
  }


  /** Whoever may see the numbers gets the bar; everyone else gets only the health state. */
  showsBar(): boolean {
    return !!this.combatant.person?.pc || !!this.isOwnerOrCan('viewHitPoints', this.combatant.person?.owner);
  }


  get health(): { state: HealthState; label: string } | null {
    if (this.showsBar()) return null;
    const lep = this.combatant.attributes?.find(attribute => attribute.type === 'lep');
    const state = lep ? healthState(lep.current, lep.max, this.thresholds) : null;
    return state ? { state, label: HEALTH_LABELS[state] } : null;
  }


  toggleExpanded(event: MouseEvent) {
    event.stopPropagation();
    this.expanded = !this.expanded;
  }


  gotoLink(event: MouseEvent, url?: string) {
    if (url) {
      event.stopPropagation();
      window.open(url, '_blank');
    }
  }


  // Read the user each time: the GM role arrives after the session user, and
  // this component outlives realtime updates.
  isOwnerOrCan(access: string, owner?: string): boolean {
    const user = this.auth.user;
    return user && (user.isGM || user[access] || user.id === owner);
  }


  setInitiative() {
    this.popover.showPopover(
      `Ini ${this.combatant.person ? this.combatant.person.name : this.combatant.name}`,
      EditInitiativeComponent,
      {
        active: this.combatant.active,
        combatantId: this.combatant.id,
        initiative: this.combatant.initiative
      },
    );
  }


  setStates() {
    this.popover.showPopover(
      `Zustände ${this.combatant.person ? this.combatant.person.name : this.combatant.name}`,
      EditStatesComponent,
      this.combatant,
    );
  }



  showMenu() {
    if (!this.combatant.person) {
      this.popover.showPopover(this.combatant.name, CombatantMenuComponent, this.combatant);
    }
  }

  protected readonly CombatService = CombatService;
}
