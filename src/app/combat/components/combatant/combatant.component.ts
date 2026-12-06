import { Component, Input, ChangeDetectionStrategy, inject } from '@angular/core';
import { faDizzy, faUserNinja } from '@fortawesome/free-solid-svg-icons';

import type { Combatant } from '../../models/combatant';
import { environment } from '../../../../environments/environment';
import { EditInitiativeComponent } from '../edit-initiative/edit-initiative.component';
import { PopoverService } from '../../../core/services/popover.service';
import { AuthService } from '../../../core/services/auth.service';
import { CombatantMenuComponent } from '../combatant-menu/combatant-menu.component';
import { EditStatesComponent } from '../edit-states/edit-states.component';
import { CombatService } from '../../services/combat.service';



@Component({
  selector: 'app-combatant',
  templateUrl: './combatant.component.html',
  styleUrls: ['./combatant.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class CombatantComponent {
  private auth = inject(AuthService);
  private popover = inject(PopoverService);

  @Input() combatant: Combatant;
  @Input() showAsList: boolean;
  displayAsBox: boolean;
  faDizzy = faDizzy;
  faUserNinja = faUserNinja;

  constructor() {
    this.displayAsBox = environment.tenant === 'tde5';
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
