import { ChangeDetectionStrategy, Component, computed, inject, input, signal, viewChildren } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { Observable, of } from 'rxjs';
import { catchError, map, startWith, switchMap } from 'rxjs/operators';

import { EnemyService } from '../../../enemies/services/enemy.service';
import type { Enemy } from '../../../enemies/models/enemy';
import type { Note } from '../../../notes/models/note';
import { NotesService } from '../../../notes/services/notes.service';
import type { Person } from '../../../people/models/person';
import { canSee, visibleName } from '../../../people/person-access';
import { PeopleService } from '../../../people/services/people.service';
import type { Place } from '../../../places/models/place';
import { PlaceService } from '../../../places/services/place.service';
import type { Quest } from '../../../quests/models/quest';
import { QuestsService } from '../../../quests/services/quests.service';
import { InfoType } from '../../../core/enums/info-type.enum';
import { AuthService } from '../../../core/services/auth.service';
import { ConfigService } from '../../../core/services/config.service';
import { DataService } from '../../../core/services/data.service';
import type { LookupRef } from '../../../core/models/lookup';
import type { MentionEntityType } from '../../markdown/mentions';
import type { Info } from '../../models/info';
import { SharedModule } from '../../shared.module';
import { UiInfoWidgetComponent } from '../info-widget/info-widget.component';

type InfoMap = Map<InfoType, Info[]>;
interface Loaded<T> {
  state: 'loading' | 'missing' | 'ready';
  value?: T;
}
type LoadedEntity = Loaded<unknown> & { type: MentionEntityType };

/** Where the info entries of a type hang; notes and enemies have none. */
const INFO_COLLECTIONS: Partial<Record<MentionEntityType, string>> = {
  person: PeopleService.collection,
  place: PlaceService.collection,
  quest: QuestsService.collection,
};

/** The services start with an empty list, so an empty one is not loaded yet. */
function find<T extends { id: string }>(items: T[], id: string): Loaded<T> {
  const value = items.find(item => item.id === id);
  if (value) return { state: 'ready', value };
  return { state: items.length ? 'missing' : 'loading' };
}

/**
 * One entry to read, compact, in full: a person, place, quest, note or enemy.
 * Used by the session flow (`editable`: info entries and notes are edited in
 * place) and the lookup panel (read-only). Not in SharedModule, which it uses.
 */
@Component({
  selector: 'ui-entity-view',
  imports: [CommonModule, SharedModule],
  templateUrl: './entity-view.component.html',
  styleUrl: './entity-view.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiEntityViewComponent {
  private readonly data = inject(DataService);
  private readonly people = inject(PeopleService);
  private readonly places = inject(PlaceService);
  private readonly quests = inject(QuestsService);
  private readonly notes = inject(NotesService);
  private readonly enemies = inject(EnemyService);

  readonly type = input.required<MentionEntityType>();
  readonly entityId = input.required<string>();
  readonly editable = input(false);
  /** The name beside the picture, where no header around the view shows it. */
  readonly showName = input(false);
  /** "Erwähnt in" at the end. */
  readonly backlinks = input(false);
  /**
   * The entries, from a container that watches those of many entities at once;
   * null while they load. Without it the view watches its own.
   */
  readonly infos = input<InfoMap | null>();

  protected readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  private readonly target = computed(
    () => ({ type: this.type(), id: this.entityId() }),
    { equal: (a, b) => a.type === b.type && a.id === b.id },
  );
  private readonly entity = toSignal(toObservable(this.target).pipe(
    switchMap(({ type, id }) => this.watch(type, id).pipe(startWith<LoadedEntity>({ type, state: 'loading' }))),
  ));
  protected readonly state = computed(() => this.entity()?.state ?? 'loading');
  protected readonly person = computed(() => this.value<Person>('person'));
  protected readonly place = computed(() => this.value<Place>('place'));
  protected readonly quest = computed(() => this.value<Quest>('quest'));
  protected readonly note = computed(() => this.value<Note>('note'));
  protected readonly enemy = computed(() => this.value<Enemy>('enemy'));
  protected readonly schema = toSignal(this.enemies.schema$, { initialValue: 'loading' as const });

  protected readonly collection = computed(() => INFO_COLLECTIONS[this.type()] ?? null);
  private readonly ownTarget = computed(
    () => this.infos() === undefined && this.collection() ? { id: this.entityId(), collection: this.collection()! } : null,
    { equal: (a, b) => a?.id === b?.id && a?.collection === b?.collection },
  );
  private readonly ownInfos = toSignal(toObservable(this.ownTarget).pipe(
    switchMap(target => target
      ? this.data.getInfos(target.id, target.collection).pipe(catchError(() => of(null)), startWith(null))
      : of(null)),
  ), { initialValue: null });
  protected readonly entries = computed<InfoMap | null>(() => this.infos() ?? this.ownInfos());

  protected readonly categories = Object.entries(ConfigService.infoTypes)
    .map(([key, label]) => ({ type: Number(key) as InfoType, label }));
  protected readonly relativeTypes = PeopleService.relativeTypes;
  protected readonly placeTypes = PlaceService.placeTypes;
  protected readonly questTypes = QuestsService.questTypes;
  protected readonly canSee = canSee;
  protected readonly visibleName = visibleName;
  protected readonly canEditInfo = computed(() => {
    const user = this.user();
    return (info: Info) => this.editable() && !!user && (!!user.isGM || user.id === info.owner);
  });
  protected readonly canEditNote = computed(() => {
    const user = this.user();
    const note = this.note();
    return this.editable() && !!note && !!user && (!!user.isGM || user.id === note.owner);
  });

  private readonly widgets = viewChildren(UiInfoWidgetComponent);
  protected readonly editingNote = signal(false);
  /** Something typed here would be lost if the view went away. */
  readonly editing = computed(() => this.editingNote() || this.widgets().some(widget => widget.isEditing()));

  readonly noteForm = new FormGroup({
    title: new FormControl('', { nonNullable: true }),
    category: new FormControl('', { nonNullable: true }),
    content: new FormControl('', { nonNullable: true }),
  });
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  addInfo(type: InfoType): void {
    this.widgets().find(widget => widget.type() === type)?.add();
  }

  editNote(): void {
    const note = this.note();
    if (!note || !this.canEditNote()) return;
    this.noteForm.setValue({ title: note.title ?? '', category: note.category ?? '', content: note.content ?? '' });
    this.error.set(null);
    this.editingNote.set(true);
  }

  cancelNote(): void {
    if (!this.saving()) this.editingNote.set(false);
  }

  async saveNote(): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true);
    const { success } = await this.notes.store(this.noteForm.getRawValue(), this.entityId());
    this.saving.set(false);
    if (success) {
      this.editingNote.set(false);
    } else {
      this.error.set('Die Notiz wurde nicht gespeichert. Du darfst sie vermutlich nicht bearbeiten.');
    }
  }

  protected ref(type: MentionEntityType, id: string, name: string): LookupRef {
    return { type, id, name };
  }

  private value<T>(type: MentionEntityType): T | null {
    const entity = this.entity();
    return entity?.type === type ? (entity.value as T | undefined) ?? null : null;
  }

  private watch(type: MentionEntityType, id: string): Observable<LoadedEntity> {
    const typed = <T>(loaded: Loaded<T>): LoadedEntity => ({ type, ...loaded });
    switch (type) {
      case 'person': return this.people.getPeople().pipe(map(items => typed(find(items, id))));
      case 'place': return this.places.getPlaces().pipe(map(items => typed(find(items, id))));
      case 'quest': return this.quests.getQuests().pipe(map(items => typed(find(items, id))));
      case 'note': return this.notes.getNotes().pipe(map(items => typed(find(items, id))));
      case 'enemy': return this.enemies.getEnemyById(id).pipe(map(enemy => typed<Enemy>(
        enemy === undefined ? { state: 'loading' }
          : enemy === null || enemy === 'error' ? { state: 'missing' }
            : { state: 'ready', value: enemy },
      )));
    }
  }
}
