import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

import type { AuthUser } from '../../../auth/models/auth-user';
import type { Person } from '../../../people/models/person';
import { canSee, visibleName } from '../../../people/person-access';

/** A person the viewer pinned; the pin takes them off again. docs/design/components/PinCard. */
@Component({
  selector: 'app-pin-card',
  templateUrl: './pin-card.component.html',
  styleUrl: './pin-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class PinCardComponent {
  readonly person = input.required<Person>();
  readonly viewer = input.required<AuthUser | null>();
  readonly unpin = output<void>();

  protected readonly name = computed(() => visibleName(this.viewer(), this.person()));
  /** Title or profession, and whereabouts, as far as the viewer may know them. */
  protected readonly details = computed(() => {
    const person = this.person();
    const viewer = this.viewer();
    return [
      (canSee(viewer, person, 'viewTitle') && person.title) || person.profession,
      canSee(viewer, person, 'viewLocation') && person.location?.name,
    ].filter(Boolean).join(' · ');
  });
}
