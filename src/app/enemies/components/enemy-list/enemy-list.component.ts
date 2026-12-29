import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PopoverService } from '../../../core/services/popover.service';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';
import type { Enemy } from '../../models/enemy';
import { EnemyService } from '../../services/enemy.service';
import { EditEnemyComponent } from '../edit-enemy/edit-enemy.component';

export interface EnemyCategory<T> {
  name: string;
  enemies: T[];
}

export const NO_CATEGORY = 'Ohne Kategorie';
const FILTER = 'enemies-filter';

/** Bases grouped by category (uncategorised last), each with its variants. */
export function groupByCategory<T extends { category: string | null; parentId?: string | null }>(enemies: T[]): EnemyCategory<T>[] {
  const groups = new Map<string, T[]>();
  for (const enemy of enemies.filter((e) => !e.parentId)) {
    const name = enemy.category || NO_CATEGORY;
    groups.set(name, [...(groups.get(name) ?? []), enemy]);
  }
  return [...groups.entries()]
    .map(([name, list]) => ({ name, enemies: list }))
    .sort((a, b) => (a.name === NO_CATEGORY ? 1 : b.name === NO_CATEGORY ? -1 : a.name.localeCompare(b.name)));
}

/** Bases that match the filter themselves (with all variants) or through a variant (with only those). */
export function filterEnemies(enemies: Enemy[], text: string): Enemy[] {
  const query = parseFilterQuery(text);
  const matches = (enemy: Enemy, base?: Enemy) =>
    matchesFilterQuery(query, [enemy.name, enemy.category ?? '', base?.name ?? '']);
  return enemies.filter(enemy => !enemy.parentId).flatMap(base => {
    if (matches(base)) return [base];
    const variants = base.variants.filter(variant => matches(variant, base));
    return variants.length ? [{ ...base, variants }] : [];
  });
}

/** Gegner: the library for GMs, a card per base with its variants; for players the types shared with them. */
@Component({
  selector: 'app-enemy-list',
  templateUrl: './enemy-list.component.html',
  styleUrl: './enemy-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class EnemyListComponent {
  private readonly enemyService = inject(EnemyService);
  private readonly popover = inject(PopoverService);

  /** undefined until the users table has loaded. */
  protected readonly isGM = toSignal(inject(AuthService).user$.pipe(map(user => user?.isGM)));

  private readonly enemies = toSignal(this.enemyService.getEnemies(), { initialValue: [] as Enemy[] });
  protected readonly schema = toSignal(this.enemyService.schema$, { initialValue: 'loading' as const });
  protected readonly hasSchema = computed(() => !!this.schema() && typeof this.schema() !== 'string');
  protected readonly filter = signal(readFilter());
  protected readonly categories = computed(() => groupByCategory(
    this.filter().trim() ? filterEnemies(this.enemies(), this.filter()) : this.enemies()));

  constructor() {
    inject(NavigationService).setPageLabel('Gegner');
  }

  protected setFilter(text: string): void {
    this.filter.set(text);
    try {
      localStorage.setItem(FILTER, text);
    } catch {
      // Private mode: the filter is simply not remembered.
    }
  }

  protected showAddDialog(): void {
    this.popover.showPopover('Neuer Gegner', EditEnemyComponent, {});
  }

  protected retrySchema(): void {
    void this.enemyService.getSchema();
  }
}

function readFilter(): string {
  try {
    return localStorage.getItem(FILTER) || '';
  } catch {
    return '';
  }
}
