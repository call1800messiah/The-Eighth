import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { QuickDiceComponent } from './components/quick-dice/quick-dice.component';
import { HitLocationDieComponent } from './components/hit-location-die/hit-location-die.component';
import { RecentRollsComponent } from './components/recent-rolls/recent-rolls.component';
import { SharedModule } from '../shared/shared.module';



@NgModule({
  declarations: [
    HitLocationDieComponent,
    QuickDiceComponent,
    RecentRollsComponent,
  ],
  exports: [
    HitLocationDieComponent,
    QuickDiceComponent,
    RecentRollsComponent,
  ],
  imports: [
    CommonModule,
    SharedModule,
  ],
})
export class DiceModule { }
