import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import type { Note } from '../../models/note';
import { NotesService } from '../../services/notes.service';
import { AuthService } from '../../../core/services/auth.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PopoverService } from '../../../core/services/popover.service';
import { NO_CATEGORY, groupByCategory } from '../../../shared/ui/values/rule-rows';
import type { FilterChip } from '../../../shared/ui/filter-chips/filter-chips.component';
import { EditedItems } from '../../../shared/utils/edited-items';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';
import { linkedItem } from '../../../shared/utils/linked-item';
import { readSetting, storeSetting } from '../../../shared/utils/stored-setting';
import { EditNoteComponent } from '../edit-note/edit-note.component';

const FILTER = 'notes-filter';

/** Notizen: every note the viewer can see, a section per category. */
@Component({
  selector: 'app-list-notes',
  templateUrl: './list-notes.component.html',
  styleUrl: './list-notes.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class ListNotesComponent {
  private readonly noteService = inject(NotesService);
  private readonly popover = inject(PopoverService);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });

  protected readonly edited = new EditedItems<Note>();
  private readonly live = toSignal(this.noteService.getNotes(), { initialValue: [] as Note[] });
  protected readonly notes = computed(() => this.edited.hold(this.live()));
  protected readonly withImages = toSignal(this.noteService.getNotesWithImages(), { initialValue: new Set<string>() as ReadonlySet<string> });

  protected readonly filter = signal(readSetting(FILTER));
  /** The largest categories first, "Ohne Kategorie" last. */
  protected readonly chips = computed<FilterChip[]>(() => groupByCategory(this.notes())
    .map(({ category, items }) => ({ key: category, label: category, count: items.length }))
    .sort((a, b) => Number(a.key === NO_CATEGORY) - Number(b.key === NO_CATEGORY) || b.count - a.count));
  /** Back to "Alle" when the last note of the category is gone. */
  protected readonly category = linkedSignal<FilterChip[], string | null>({
    source: this.chips,
    computation: (chips, previous) => chips.find(chip => chip.key === previous?.value)?.key ?? null,
  });
  protected readonly sections = computed(() => {
    const query = parseFilterQuery(this.filter());
    const category = this.category();
    return groupByCategory(this.notes().filter(note => this.edited.has(note.id) || (
      (category === null || (note.category?.trim() || NO_CATEGORY) === category)
      && matchesFilterQuery(query, [note.title, note.category, note.content])
    )));
  });
  protected readonly emptyText = computed(() =>
    !this.noteService.loaded() ? 'Lädt …' : this.notes().length ? 'Keine Notiz passt zum Filter.' : 'Noch keine Notizen.');
  /** Cleared for this visit only: the stored filter stays. */
  protected readonly linked = linkedItem('note', this.live, () => {
    this.filter.set('');
    this.category.set(null);
  });

  constructor() {
    inject(NavigationService).setPageLabel('Notizen');
  }

  protected canEdit(note: Note): boolean {
    const user = this.user();
    return !!user && (user.isGM || user.id === note.owner);
  }

  setFilter(text: string): void {
    this.filter.set(text);
    storeSetting(FILTER, text);
  }

  add(): void {
    const category = this.category();
    this.popover.showPopover('Neue Notiz', EditNoteComponent, category && category !== NO_CATEGORY ? { category } : {});
  }
}
