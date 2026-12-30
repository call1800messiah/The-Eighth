import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import { AuthService } from '../../../core/services/auth.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PopoverService } from '../../../core/services/popover.service';
import type { Person } from '../../../people/models/person';
import { visibleName } from '../../../people/person-access';
import { PeopleService } from '../../../people/services/people.service';
import { EditedItems } from '../../../shared/utils/edited-items';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';
import { readSetting, storeSetting } from '../../../shared/utils/stored-setting';
import { carrierBlocks } from '../../carriers';
import type { InventoryItem } from '../../models/inventory-item';
import { InventoryService } from '../../services/inventory.service';
import { EditItemComponent } from '../edit-item/edit-item.component';

const FILTER = 'inventory-filter';

/** Inventar: a block per carrier with everything they have. */
@Component({
  selector: 'app-list',
  templateUrl: './list.component.html',
  styleUrl: './list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class ListComponent {
  private readonly inventory = inject(InventoryService);
  private readonly popover = inject(PopoverService);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  private readonly people = toSignal(inject(PeopleService).getPeople(), { initialValue: [] as Person[] });

  protected readonly edited = new EditedItems<InventoryItem>();
  private readonly live = toSignal(this.inventory.getInventory(), { initialValue: [] as InventoryItem[] });
  private readonly items = computed(() => this.edited.hold(this.live()));
  protected readonly filter = signal(readSetting(FILTER));
  protected readonly blocks = computed(() => {
    const query = parseFilterQuery(this.filter());
    return carrierBlocks(this.items().filter(item =>
      this.edited.has(item.id) || matchesFilterQuery(query, [item.name, item.character])));
  });
  /** The person behind a carrier, by the full or first name the viewer may see. */
  protected readonly carriers = computed(() => {
    const people = new Map<string, Person>();
    for (const person of this.people()) {
      const name = visibleName(this.user(), person);
      const first = name.split(' ')[0];
      people.set(name, person);
      // Of several with the same first name, the player character is meant.
      if (!people.has(first) || (person.pc && !people.get(first)!.pc)) people.set(first, person);
    }
    return people;
  });
  protected readonly emptyText = computed(() =>
    !this.inventory.loaded() ? 'Lädt …' : this.items().length ? 'Kein Gegenstand passt zum Filter.' : 'Noch keine Gegenstände.');

  constructor() {
    inject(NavigationService).setPageLabel('Inventar');
  }

  protected canEdit(item: InventoryItem): boolean {
    const user = this.user();
    return !!user && (user.isGM || user.id === item.owner);
  }

  setFilter(text: string): void {
    this.filter.set(text);
    storeSetting(FILTER, text);
  }

  add(character?: string): void {
    this.popover.showPopover('Neuer Gegenstand', EditItemComponent, character ? { character } : {});
  }
}
