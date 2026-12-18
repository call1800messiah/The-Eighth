import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { OverviewComponent } from './components/overview/overview.component';
import { CombatRoutingModule } from './combat-routing.module';
import { SharedModule } from '../shared/shared.module';
import { AddPersonAsCombatantComponent } from './components/add-person-as-combatant/add-person-as-combatant.component';
import { EditInitiativeComponent } from './components/edit-initiative/edit-initiative.component';
import { CombatantMenuComponent } from './components/combatant-menu/combatant-menu.component';
import { CombatantComponent } from './components/combatant/combatant.component';
import { EditStatesComponent } from './components/edit-states/edit-states.component';
import { AddEnemiesComponent } from './components/add-enemies/add-enemies.component';
import { PeopleModule } from '../people/people.module';
import { EditCombatantStatsComponent } from './components/edit-combatant-stats/edit-combatant-stats.component';
import { CombatMapPickerComponent } from './components/combat-map-picker/combat-map-picker.component';
import { CombatMapComponent } from './components/combat-map/combat-map.component';
import { AttackRollComponent } from './components/attack-roll/attack-roll.component';
import { DamageRequestsComponent } from './components/damage-requests/damage-requests.component';


@NgModule({
  declarations: [
    OverviewComponent,
    AddPersonAsCombatantComponent,
    EditInitiativeComponent,
    CombatantMenuComponent,
    CombatantComponent,
    EditStatesComponent,
    CombatMapComponent,
    CombatMapPickerComponent,
    AddEnemiesComponent,
    EditCombatantStatsComponent,
    AttackRollComponent,
    DamageRequestsComponent,
  ],
  imports: [
    CommonModule,
    CombatRoutingModule,
    SharedModule,
    PeopleModule,
  ]
})
export class CombatModule { }
