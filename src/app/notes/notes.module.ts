import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SharedModule } from '../shared/shared.module';
import { NotesRoutingModule } from './notes-routing.module';
import { NoteCardModule } from './note-card.module';
import { ListNotesComponent } from './components/list-notes/list-notes.component';



@NgModule({
  declarations: [
    ListNotesComponent,
  ],
  imports: [
    CommonModule,
    NoteCardModule,
    NotesRoutingModule,
    SharedModule,
  ],
})
export class NotesModule { }
