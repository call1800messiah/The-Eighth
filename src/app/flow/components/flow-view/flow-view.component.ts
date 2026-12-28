import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { of } from 'rxjs';
import { map, retry, startWith, switchMap } from 'rxjs/operators';

import type { EnrichedFlowItem } from '../../models';
import { entityIdOf } from '../../flow-choice';
import { readOpenItems, storeOpenItems } from '../../open-items';
import { FlowService } from '../../services/flow.service';
import type { User } from '../../../core/models/user';
import { AuthService } from '../../../core/services/auth.service';
import { DataService } from '../../../core/services/data.service';
import { LookupService } from '../../../core/services/lookup.service';
import { PopoverService } from '../../../core/services/popover.service';
import { ToastService } from '../../../core/services/toast.service';
import { EditNoteComponent } from '../../../notes/components/edit-note/edit-note.component';
import { canSee, visibleName } from '../../../people/person-access';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';

const FILTER_KEY = 'flow-view-filter';

interface ItemsSource {
  flowId: string;
  items: EnrichedFlowItem[];
  editing: ReadonlySet<string>;
}

/** A session as one scrolling document: its items in order, several open at once. */
@Component({
  selector: 'app-flow-view',
  templateUrl: './flow-view.component.html',
  styleUrl: './flow-view.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class FlowViewComponent {
  private readonly flowService = inject(FlowService);
  private readonly data = inject(DataService);
  private readonly popover = inject(PopoverService);
  private readonly toast = inject(ToastService);
  private readonly lookup = inject(LookupService);

  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  protected readonly isGM = computed(() => !!this.user()?.isGM);

  readonly flowId = toSignal(inject(ActivatedRoute).paramMap.pipe(map(params => params.get('id') ?? '')), { initialValue: '' });
  private readonly flowId$ = toObservable(this.flowId);
  protected readonly flow = toSignal(this.flowId$.pipe(switchMap(id => this.flowService.getFlowById(id))), { initialValue: null });
  protected readonly loaded = this.flowService.loaded;

  private readonly loadedItems = toSignal(this.flowId$.pipe(
    switchMap(id => this.flowService.getEnrichedFlowItems(id).pipe(startWith([] as EnrichedFlowItem[]))),
  ), { initialValue: [] as EnrichedFlowItem[] });
  /** Items with an open editor. */
  private readonly editing = signal<ReadonlySet<string>>(new Set());
  /** The items, and those that left the flow or lost their entity while something is being edited in them. */
  private readonly allItems = linkedSignal<ItemsSource, EnrichedFlowItem[]>({
    source: () => ({ flowId: this.flowId(), items: this.loadedItems(), editing: this.editing() }),
    computation: ({ flowId, items, editing }, previous) =>
      previous?.source.flowId === flowId ? keepEdited(items, previous.value, editing) : items,
  });
  /** Players do not see that something hidden from them, or deleted, is in the flow. */
  protected readonly items = computed(() => this.isGM() ? this.allItems() : this.allItems().filter(item => item.entity));

  readonly filter = signal(localStorage.getItem(FILTER_KEY) ?? '');
  protected readonly shown = computed(() => {
    const matching = new Set(filterItems(this.items(), this.filter(), this.user()).map(item => item.id));
    // Filtering out an item that is being edited would drop the typed text.
    return this.items().filter(item => matching.has(item.id) || this.editing().has(item.id));
  });
  /** Only an unfiltered list has a meaningful order. */
  readonly canReorder = computed(() => this.isGM() && !this.filter().trim());

  private readonly openItems = signal<ReadonlySet<string>>(new Set());
  protected readonly anyOpen = computed(() => this.shown().some(item => this.isOpen(item)));
  protected readonly allOpen = computed(() => this.shown().every(item => !item.entity || this.isOpen(item)));

  /** One watch for the info entries of the whole flow (see DataService.getInfosOf). */
  private readonly entityIds = computed(
    () => this.items().filter(item => item.type !== 'note').map(entityIdOf).sort(),
    { equal: (a, b) => a.join() === b.join() },
  );
  private readonly infos = toSignal(toObservable(this.entityIds).pipe(
    switchMap(ids => ids.length ? this.data.getInfosOf(ids).pipe(retry({ delay: 5000 })) : of(new Map())),
  ), { initialValue: null });

  protected readonly editingHead = signal(false);

  constructor() {
    effect(() => {
      const id = this.flowId();
      untracked(() => {
        this.openItems.set(id ? readOpenItems(id) : new Set());
        this.editing.set(new Set());
        this.editingHead.set(false);
      });
    });
  }

  isOpen(item: EnrichedFlowItem): boolean {
    return this.openItems().has(item.id) || this.editing().has(item.id);
  }

  protected infosOf(item: EnrichedFlowItem) {
    const infos = this.infos();
    return infos ? infos.get(entityIdOf(item)) ?? new Map() : null;
  }

  toggle(item: EnrichedFlowItem): void {
    if (this.editing().has(item.id)) return;
    const open = new Set(this.openItems());
    if (!open.delete(item.id)) open.add(item.id);
    this.setOpen(open);
  }

  openAll(): void {
    this.setOpen(new Set([...this.openItems(), ...this.shown().map(item => item.id)]));
  }

  /** Items with an open editor stay open. */
  closeAll(): void {
    const shown = new Set(this.shown().map(item => item.id));
    this.setOpen(new Set([...this.openItems()].filter(id => !shown.has(id) || this.editing().has(id))));
  }

  setEditing(item: EnrichedFlowItem, editing: boolean): void {
    const next = new Set(this.editing());
    if (editing) next.add(item.id); else next.delete(item.id);
    this.editing.set(next);
  }

  setFilter(text: string): void {
    localStorage.setItem(FILTER_KEY, text);
    this.filter.set(text);
  }

  search(): void {
    this.lookup.openSearch();
  }

  addNote(): void {
    const flowId = this.flowId();
    this.popover.showPopover('Neue Notiz', EditNoteComponent, {
      onSave: async (note: { id: string }) => {
        if (!await this.flowService.addItem(flowId, { type: 'note', noteId: note.id })) {
          this.toast.show('Die Notiz ist gespeichert, konnte aber nicht in den Ablauf.');
        }
      },
    });
  }

  async onDrop(event: Pick<CdkDragDrop<EnrichedFlowItem[]>, 'previousIndex' | 'currentIndex'>): Promise<void> {
    if (!this.canReorder() || event.previousIndex === event.currentIndex) return;
    const items = [...this.items()];
    moveItemInArray(items, event.previousIndex, event.currentIndex);
    if (!await this.flowService.reorderItems(this.flowId(), items)) {
      this.toast.show('Die Reihenfolge wurde nicht gespeichert.');
    }
  }

  async removeItem(item: EnrichedFlowItem): Promise<void> {
    if (!await this.flowService.removeItem(this.flowId(), item.id)) {
      this.toast.show('Das Element konnte nicht entfernt werden.');
    }
  }

  private setOpen(open: Set<string>): void {
    // Items that left the flow must not pile up in the storage.
    const present = new Set(this.allItems().map(item => item.id));
    const kept = new Set([...open].filter(id => present.has(id)));
    this.openItems.set(kept);
    storeOpenItems(this.flowId(), kept);
  }
}

/**
 * Items being edited stay as they were last when they are removed elsewhere or
 * lose their entity: with them the editor and the typed text would go.
 */
export function keepEdited(items: EnrichedFlowItem[], previous: EnrichedFlowItem[], editing: ReadonlySet<string>): EnrichedFlowItem[] {
  const edited = new Map(previous.filter(item => editing.has(item.id)).map(item => [item.id, item]));
  const kept = items.map(item => item.entity ? item : edited.get(item.id) ?? item);
  previous.forEach((item, index) => {
    if (edited.has(item.id) && !kept.some(other => other.id === item.id)) kept.splice(index, 0, item);
  });
  return kept;
}

/**
 * An item whose entity is gone or hidden has nothing to match, so any filter
 * leaves it out. What of a person is hidden from the viewer does not match.
 */
export function filterItems(items: EnrichedFlowItem[], text: string, user: User | null): EnrichedFlowItem[] {
  const query = parseFilterQuery(text);
  if (!query.length) return items;
  return items.filter(item => {
    const entity = item.entity as Record<string, any> | null;
    if (!entity) return false;
    const [name, title] = item.type === 'person'
      ? [visibleName(user, item.entity), canSee(user, item.entity, 'viewTitle') ? item.entity.title : '']
      : [entity['name'], entity['title']];
    return matchesFilterQuery(query, [name, title, entity['description'], entity['content']]);
  });
}
