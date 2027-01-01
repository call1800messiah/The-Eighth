import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { NoteCardModule } from '../notes/note-card.module';
import { SharedModule } from '../shared/shared.module';
import { CharacterCardComponent } from './components/character-card/character-card.component';
import { EditCampaignComponent } from './components/edit-campaign/edit-campaign.component';
import { EditEventComponent } from './components/edit-event/edit-event.component';
import { OverviewComponent } from './components/overview/overview.component';
import { OverviewSessionsComponent } from './components/overview-sessions/overview-sessions.component';
import { PinCardComponent } from './components/pin-card/pin-card.component';
import { QuickNoteComponent } from './components/quick-note/quick-note.component';
import { TimelineComponent } from './components/timeline/timeline.component';
import { OverviewRoutingModule } from './overview-routing.module';



@NgModule({
  declarations: [
    CharacterCardComponent,
    EditCampaignComponent,
    EditEventComponent,
    OverviewComponent,
    OverviewSessionsComponent,
    PinCardComponent,
    QuickNoteComponent,
    TimelineComponent,
  ],
  imports: [
    CommonModule,
    NoteCardModule,
    OverviewRoutingModule,
    SharedModule,
  ],
})
export class OverviewModule { }
