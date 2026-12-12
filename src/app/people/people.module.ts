import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { ListComponent } from './components/list/list.component';
import { PeopleRoutingModule } from './people-routing.module';
import { PersonSummaryComponent } from './components/person-summary/person-summary.component';
import { ScenesComponent } from './components/scenes/scenes.component';
import { SharedModule } from '../shared/shared.module';
import { EditPersonComponent } from './components/edit-person/edit-person.component';
import { PersonComponent } from './components/person/person.component';
import { AttributesComponent } from './components/attributes/attributes.component';
import { CapabilityListComponent } from './components/capability-list/capability-list.component';
import { EditCapabilityComponent } from './components/edit-capability/edit-capability.component';
import { EditSceneComponent } from './components/edit-scene/edit-scene.component';
import { EditAttacksComponent } from './components/edit-attacks/edit-attacks.component';
import { StatsComponent } from './components/stats/stats.component';
import { PersonSelectorComponent } from './components/person-selector/person-selector.component';
import { PersonAchievementsComponent } from './components/person-achievements/person-achievements.component';
import { RulesModule } from '../rules/rules.module';



@NgModule({
  declarations: [
    AttributesComponent,
    CapabilityListComponent,
    EditAttacksComponent,
    EditCapabilityComponent,
    EditSceneComponent,
    EditPersonComponent,
    ListComponent,
    PersonAchievementsComponent,
    PersonComponent,
    PersonSelectorComponent,
    PersonSummaryComponent,
    ScenesComponent,
    StatsComponent,
  ],
  imports: [
    CommonModule,
    PeopleRoutingModule,
    SharedModule,
    RulesModule,
  ],
  exports: [
    AttributesComponent,
    EditPersonComponent,
    PersonComponent,
    PersonSelectorComponent,
    StatsComponent,
  ]
})
export class PeopleModule { }
