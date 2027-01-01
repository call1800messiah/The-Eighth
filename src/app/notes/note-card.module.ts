import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';

import { SharedModule } from '../shared/shared.module';
import { EditNoteComponent } from './components/edit-note/edit-note.component';
import { NoteCardComponent } from './components/note-card/note-card.component';

/** The note card and its form, without the notes page and its routes: for the Übersicht too. */
@NgModule({
  declarations: [EditNoteComponent, NoteCardComponent],
  imports: [CommonModule, SharedModule],
  exports: [NoteCardComponent],
})
export class NoteCardModule { }
