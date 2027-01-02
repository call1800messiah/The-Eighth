import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { ListComponent } from './components/list/list.component';
import { PeopleRoutingModule } from './people-routing.module';
import { SharedModule } from '../shared/shared.module';
import { EditPersonComponent } from './components/edit-person/edit-person.component';
import { PersonComponent } from './components/person/person.component';
import { EditCapabilityComponent } from './components/edit-capability/edit-capability.component';
import { EditAttacksComponent } from './components/edit-attacks/edit-attacks.component';
import { StatsComponent } from './components/stats/stats.component';
import { PersonSelectorComponent } from './components/person-selector/person-selector.component';
import { PersonAchievementsComponent } from './components/person-achievements/person-achievements.component';
import { AttacksComponent } from '../combat/components/attacks/attacks.component';
import { RulesModule } from '../rules/rules.module';



@NgModule({
  declarations: [
    EditAttacksComponent,
    EditCapabilityComponent,
    EditPersonComponent,
    ListComponent,
    PersonAchievementsComponent,
    PersonComponent,
    PersonSelectorComponent,
    StatsComponent,
  ],
  imports: [
    AttacksComponent,
    CommonModule,
    PeopleRoutingModule,
    SharedModule,
    RulesModule,
  ],
  exports: [
    RulesModule,
    EditPersonComponent,
    PersonSelectorComponent,
    StatsComponent,
  ]
})
export class PeopleModule { }
