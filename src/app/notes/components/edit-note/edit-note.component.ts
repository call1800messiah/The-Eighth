import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, ChangeDetectionStrategy, SimpleChanges, inject } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup } from '@angular/forms';
import { Subscription } from 'rxjs';

import type { Note } from '../../models/note';
import { PopoverChild } from '../../../shared';
import { AuthService } from '../../../core/services/auth.service';
import { NotesService } from '../../services/notes.service';
import { DataService } from '../../../core/services/data.service';
import { InfoType } from '../../../core/enums/info-type.enum';

export interface EditNoteProps extends Partial<Note> {
  onSave?: (note: Note) => void;
}

@Component({
  selector: 'app-edit-note',
  templateUrl: './edit-note.component.html',
  styleUrl: './edit-note.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class EditNoteComponent implements OnChanges, OnDestroy, OnInit, PopoverChild {
  private auth = inject(AuthService);
  private dataService = inject(DataService);
  private noteService = inject(NotesService);

  @Input() props: EditNoteProps;
  @Output() dismissPopover = new EventEmitter<boolean>();
  @Output() dirtyChange = new EventEmitter<boolean>();
  deleteDisabled = true;
  noteForm = new UntypedFormGroup({
    category: new UntypedFormControl(''),
    content: new UntypedFormControl(''),
    title: new UntypedFormControl(''),
  });
  userID: string;
  private subscription = new Subscription();
  private initialFormValue: { category: string; content: string; title: string } = {
    category: '', content: '', title: '',
  };

  constructor() {
    this.subscription.add(this.noteForm.valueChanges.subscribe(() => this.emitDirtyState()));
    this.subscription.add(
      this.auth.user$.subscribe((user) => {
        this.userID = user.id;
      })
    );
  }

  ngOnDestroy() {
    this.subscription.unsubscribe();
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['props']) this.syncNoteFields();
  }

  ngOnInit() {
    this.syncNoteFields();
  }

  private syncNoteFields() {
    const values = {
      category: this.props?.category ?? '',
      content: this.props?.content ?? '',
      title: this.props?.title ?? '',
    };
    this.noteForm.reset(values, { emitEvent: false });
    this.initialFormValue = values;
    this.dirtyChange.emit(false);
  }

  private emitDirtyState() {
    const current = this.noteForm.getRawValue();
    const dirty = current.category !== this.initialFormValue.category
      || current.content !== this.initialFormValue.content
      || current.title !== this.initialFormValue.title;
    this.dirtyChange.emit(dirty);
  }



  delete() {
    if (this.props.id) {
      this.dataService.delete(this.props.id, NotesService.collection).then(() => {
        this.dismissPopover.emit(true);
      });
    }
  }

  save() {
    const isNewNote = !this.props.id;

    const note: Note = {
      ...this.noteForm.value,
      type: InfoType.Note,
    };
    if (this.props.id) {
      note.owner = this.props.owner;
    } else {
      note.owner = this.userID;
    }

    this.noteService.store(note, this.props.id).then((result) => {
      // If this is a new note and we have an onSave callback, call it
      if (isNewNote && result.success && result.id && this.props.onSave) {
        const savedNote: Note = {
          ...note,
          id: result.id,
          collection: NotesService.collection
        };
        this.props.onSave(savedNote);
      }

      this.dismissPopover.emit(true);
    });
  }

  toggleDelete() {
    this.deleteDisabled = !this.deleteDisabled;
  }
}
