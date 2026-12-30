import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { Note } from '../../models/note';

/** One note in full, edited in place; a Zitat gets the quote card. docs/design/components/NoteCard. */
@Component({
  selector: 'app-note-card',
  templateUrl: './note-card.component.html',
  styleUrl: './note-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
  host: { '[class.quote]': 'quote() && !editing()', '[class.linked]': 'linked()' },
})
export class NoteCardComponent {
  readonly note = input.required<Note>();
  readonly canEdit = input(false);
  readonly editing = input(false);
  readonly hasImages = input(false);
  /** A link pointed at this note. */
  readonly linked = input(false);
  readonly edit = output<void>();
  readonly done = output<void>();

  protected readonly quote = computed(() => this.note().category?.trim().toLowerCase() === 'zitat');
}
