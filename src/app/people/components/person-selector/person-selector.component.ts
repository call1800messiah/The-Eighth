import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '../../../core/services/auth.service';
import { HeldService } from '../../services/held.service';
import { visibleName } from '../../person-access';

@Component({
  selector: 'app-person-selector',
  templateUrl: './person-selector.component.html',
  styleUrl: './person-selector.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class PersonSelectorComponent {
  protected readonly held = inject(HeldService);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });

  readonly groups = computed(() => {
    const user = this.user();
    return ['Deine Charaktere', 'Freigegeben'].map((label, index) => ({
      label,
      options: this.held.options().filter(person => (person.owner === user?.id) === (index === 0))
        .map(person => ({ id: person.id, name: visibleName(user, person) })),
    })).filter(group => group.options.length);
  });
}
