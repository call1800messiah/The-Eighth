import { Component, EventEmitter, Input, OnChanges, OnDestroy, OnInit, Output, ChangeDetectionStrategy, SimpleChanges, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Subscription } from 'rxjs';

import type { Note } from '../../models/note';
import type { PopoverChild } from '../../../shared';
import { AuthService } from '../../../core/services/auth.service';
import { NotesService } from '../../services/notes.service';
import { DataService } from '../../../core/services/data.service';
import { InfoType } from '../../../core/enums/info-type.enum';

export interface EditNoteProps extends Partial<Note> {
  onSave?: (note: Note) => void;
}

let count = 0;

/** A note's fields: on its card, or in the panel for a new one (tool "Notizen"). */
@Component({
  selector: 'app-edit-note',
  templateUrl: './edit-note.component.html',
  styleUrl: './edit-note.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class EditNoteComponent implements OnChanges, OnDestroy, OnInit, PopoverChild {
  private readonly auth = inject(AuthService);
  private readonly dataService = inject(DataService);
  private readonly noteService = inject(NotesService);

  @Input() props: EditNoteProps;
  @Output() dismissPopover = new EventEmitter<boolean>();
  @Output() dirtyChange = new EventEmitter<boolean>();

  /** Several notes can be open at once, so their field ids must differ. */
  protected readonly uid = `note-${++count}`;
  private readonly notes = toSignal(this.noteService.getNotes(), { initialValue: [] as Note[] });
  protected readonly categories = computed(() =>
    [...new Set(this.notes().map(note => note.category?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de')));
  protected readonly busy = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly error = signal<string | null>(null);

  readonly noteForm = new FormGroup({
    category: new FormControl('', { nonNullable: true }),
    content: new FormControl('', { nonNullable: true, validators: Validators.required }),
    title: new FormControl('', { nonNullable: true }),
  });
  private initial = this.noteForm.getRawValue();
  private readonly subscription = new Subscription();

  constructor() {
    this.subscription.add(this.noteForm.valueChanges.subscribe(() => this.emitDirtyState()));
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['props']) this.syncNoteFields();
  }

  ngOnInit(): void {
    this.syncNoteFields();
  }

  async delete(): Promise<void> {
    if (!this.props?.id || this.busy()) return;
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      return;
    }
    this.busy.set(true);
    const deleted = await this.dataService.delete(this.props.id, NotesService.collection);
    this.busy.set(false);
    if (deleted) this.dismissPopover.emit(true);
    else this.error.set('Die Notiz wurde nicht gelöscht.');
  }

  async save(): Promise<void> {
    if (this.busy() || this.noteForm.invalid) return;
    const id = this.props?.id;
    const value = this.noteForm.getRawValue();
    const note = {
      ...value,
      title: value.title.trim(),
      category: value.category.trim(),
      type: InfoType.Note,
      owner: id ? this.props.owner : this.auth.user?.id,
    } as Note;
    this.busy.set(true);
    this.error.set(null);
    const result = await this.noteService.store(note, id);
    this.busy.set(false);
    if (!result.success) {
      this.error.set('Die Notiz wurde nicht gespeichert.');
      return;
    }
    if (!id && result.id) {
      this.props?.onSave?.({ ...note, id: result.id, collection: NotesService.collection });
    }
    this.dismissPopover.emit(true);
  }

  private syncNoteFields(): void {
    this.initial = {
      category: this.props?.category ?? '',
      content: this.props?.content ?? '',
      title: this.props?.title ?? '',
    };
    this.noteForm.reset(this.initial, { emitEvent: false });
    this.dirtyChange.emit(false);
  }

  private emitDirtyState(): void {
    const { category, content, title } = this.noteForm.getRawValue();
    this.dirtyChange.emit(category !== this.initial.category || content !== this.initial.content || title !== this.initial.title);
  }
}
