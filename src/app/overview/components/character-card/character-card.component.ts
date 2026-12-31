import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';

import { ToastService } from '../../../core/services/toast.service';
import type { Person } from '../../../people/models/person';
import { PeopleService } from '../../../people/services/people.service';
import type { EnergyChange } from '../../../shared/ui/energy-strip/energy-strip.component';

/**
 * A living player character with their energies. For viewers who may change
 * them only: the owner, or a GM. docs/design/components/CharacterCard.
 */
@Component({
  selector: 'app-character-card',
  templateUrl: './character-card.component.html',
  styleUrl: './character-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
  host: { '[class.small]': 'player() !== null' },
})
export class CharacterCardComponent {
  private readonly people = inject(PeopleService);
  private readonly toast = inject(ToastService);

  readonly person = input.required<Person>();
  /** GM: the player's name, on the smaller card; null on one's own. */
  readonly player = input<string | null>(null);

  async change({ type, ...changes }: EnergyChange): Promise<void> {
    if (!await this.people.changeAttribute(this.person().id, type, changes)) {
      this.toast.show('Änderung ist fehlgeschlagen.');
    }
  }
}
