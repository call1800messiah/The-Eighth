import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { BehaviorSubject, Observable, combineLatest, from } from 'rxjs';
import { map } from 'rxjs/operators';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import type { EnemySchema } from '@the-eighth/stat-blocks';

import type { Enemy } from '../../models/enemy';
import { EnemyService } from '../../services/enemy.service';
import { PopoverService } from '../../../core/services/popover.service';
import { EditEnemyComponent } from '../edit-enemy/edit-enemy.component';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';

export interface EnemyCategory {
  name: string;
  enemies: Enemy[];
}

export const NO_CATEGORY = 'Ohne Kategorie';

/** Bases grouped by category (uncategorised last), each with its variants. */
export function groupByCategory(enemies: Enemy[]): EnemyCategory[] {
  const groups = new Map<string, Enemy[]>();
  for (const enemy of enemies.filter((e) => !e.parentId)) {
    const name = enemy.category || NO_CATEGORY;
    groups.set(name, [...(groups.get(name) ?? []), enemy]);
  }
  return [...groups.entries()]
    .map(([name, list]) => ({ name, enemies: list }))
    .sort((a, b) => (a.name === NO_CATEGORY ? 1 : b.name === NO_CATEGORY ? -1 : a.name.localeCompare(b.name)));
}

@Component({
  selector: 'app-enemy-list',
  templateUrl: './enemy-list.component.html',
  styleUrls: ['./enemy-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class EnemyListComponent {
  private enemyService = inject(EnemyService);
  private popover = inject(PopoverService);

  categories$: Observable<EnemyCategory[]>;
  faPlus = faPlus;
  filtered$: Observable<Enemy[]>;
  filterText: BehaviorSubject<string>;
  initialFilterText: string;
  schema$: Observable<EnemySchema | null>;

  constructor() {
    this.initialFilterText = readFilter();
    this.filterText = new BehaviorSubject<string>(this.initialFilterText);
    this.schema$ = from(this.enemyService.getSchema());
    const enemies$ = this.enemyService.getEnemies();
    this.categories$ = enemies$.pipe(map(groupByCategory));
    this.filtered$ = combineLatest([enemies$, this.filterText]).pipe(
      map(([enemies, text]) => {
        const query = parseFilterQuery(text);
        return enemies.filter((enemy) => matchesFilterQuery(query, [enemy.name, enemy.category ?? '', enemy.base?.name ?? '']));
      }),
    );
  }


  onFilterChanged(text: string): void {
    try {
      localStorage.setItem('enemies-filter', text);
    } catch {
      // Private mode: the filter is simply not remembered.
    }
    this.filterText.next(text);
  }


  showAddDialog(): void {
    this.popover.showPopover('Neuer Gegner', EditEnemyComponent, {});
  }
}

function readFilter(): string {
  try {
    return localStorage.getItem('enemies-filter') || '';
  } catch {
    return '';
  }
}
