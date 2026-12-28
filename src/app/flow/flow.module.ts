import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DragDropModule } from '@angular/cdk/drag-drop';

import { FlowRoutingModule } from './flow-routing.module';
import { SharedModule } from '../shared/shared.module';
import { UiEntityViewComponent } from '../shared/ui/entity-view/entity-view.component';
import { StoryBeatsModule } from '../story-beats/story-beats.module';

import { FlowViewComponent } from './components/flow-view/flow-view.component';
import { FlowItemComponent } from './components/flow-item/flow-item.component';
import { FlowListComponent } from './components/flow-list/flow-list.component';
import { SessionFormComponent } from './components/session-form/session-form.component';

@NgModule({
  declarations: [
    FlowViewComponent,
    FlowItemComponent,
    FlowListComponent,
    SessionFormComponent,
  ],
  imports: [
    CommonModule,
    DragDropModule,
    FlowRoutingModule,
    SharedModule,
    StoryBeatsModule,
    UiEntityViewComponent,
  ]
})
export class FlowModule { }
