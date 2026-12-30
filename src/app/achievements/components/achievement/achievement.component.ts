import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { DateTime } from 'luxon';

import type { User } from '../../../core/models/user';
import { visibleName } from '../../../people/person-access';
import type { Achievement } from '../../models/achievement';

/** One achievement, edited in place by the GM. docs/design/components/AchievementCard. */
@Component({
  selector: 'app-achievement',
  templateUrl: './achievement.component.html',
  styleUrl: './achievement.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
  host: { '[class.linked]': 'linked()' },
})
export class AchievementComponent {
  readonly achievement = input.required<Achievement>();
  /** The viewer, for the names they may see. */
  readonly user = input<User | null>(null);
  readonly canEdit = input(false);
  readonly editing = input(false);
  /** A link pointed at this achievement. */
  readonly linked = input(false);
  readonly edit = output<void>();
  readonly done = output<void>();

  protected readonly date = computed(() =>
    DateTime.fromJSDate(this.achievement().unlocked).setLocale('de').toLocaleString(DateTime.DATE_MED));
  protected readonly people = computed(() => this.achievement().people.map(person => ({
    id: person.id, name: visibleName(this.user(), person), image: person.imageThumb,
  })));
}
