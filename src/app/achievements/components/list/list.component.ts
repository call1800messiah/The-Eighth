import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import { AuthService } from '../../../core/services/auth.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PopoverService } from '../../../core/services/popover.service';
import { visibleName } from '../../../people/person-access';
import type { FilterChip } from '../../../shared/ui/filter-chips/filter-chips.component';
import { EditedItems } from '../../../shared/utils/edited-items';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';
import { linkedItem } from '../../../shared/utils/linked-item';
import { readSetting, storeSetting } from '../../../shared/utils/stored-setting';
import type { Achievement } from '../../models/achievement';
import { AchievementService } from '../../services/achievement.service';
import { EditAchievementComponent } from '../edit-achievement/edit-achievement.component';

const FILTER = 'achievements-filter';

/** Achievements, newest first, for everyone or one character. */
@Component({
  selector: 'app-list',
  templateUrl: './list.component.html',
  styleUrl: './list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class ListComponent {
  private readonly popover = inject(PopoverService);
  protected readonly user = toSignal(inject(AuthService).user$, { initialValue: null });

  protected readonly edited = new EditedItems<Achievement>();
  private readonly live = toSignal(inject(AchievementService).getAchievements(), { initialValue: null });
  protected readonly achievements = computed(() => this.edited.hold(this.live() ?? []));
  protected readonly filter = signal(readSetting(FILTER));

  /** Everyone who earned something, by name. */
  protected readonly chips = computed<FilterChip[]>(() => {
    const chips = new Map<string, FilterChip>();
    for (const { people } of this.achievements()) {
      for (const person of people) {
        const chip = chips.get(person.id) ?? { key: person.id, label: visibleName(this.user(), person), count: 0 };
        chips.set(person.id, { ...chip, count: chip.count + 1 });
      }
    }
    return [...chips.values()].sort((a, b) => a.label.localeCompare(b.label, 'de'));
  });
  protected readonly person = linkedSignal<FilterChip[], string | null>({
    source: this.chips,
    computation: (chips, previous) => chips.find(chip => chip.key === previous?.value)?.key ?? null,
  });
  protected readonly shown = computed(() => {
    const query = parseFilterQuery(this.filter());
    const person = this.person();
    return this.achievements().filter(achievement => this.edited.has(achievement.id) || (
      (person === null || achievement.people.some(({ id }) => id === person))
      && matchesFilterQuery(query, [achievement.name, achievement.description])
    ));
  });
  protected readonly emptyText = computed(() =>
    !this.live() ? 'Lädt …' : this.achievements().length ? 'Kein Achievement passt zum Filter.' : 'Noch keine Achievements.');
  /** Cleared for this visit only: the stored filter stays. */
  protected readonly linked = linkedItem('achievement', this.achievements, () => {
    this.filter.set('');
    this.person.set(null);
  });

  constructor() {
    inject(NavigationService).setPageLabel('Achievements');
  }

  setFilter(text: string): void {
    this.filter.set(text);
    storeSetting(FILTER, text);
  }

  add(): void {
    this.popover.showPopover('Neues Achievement', EditAchievementComponent, {});
  }
}
