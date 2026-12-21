import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { CheckRollService } from '../../services/check-roll.service';
import { UiStepperComponent } from '../stepper/stepper.component';

/** The Held panel's "Modifikator": the shared modifier for the next roll (+N is easier). */
@Component({
  selector: 'ui-roll-modifier',
  imports: [UiStepperComponent],
  template: `
    <div class="ui-mod">
      <span class="te-label">Modifikator</span>
      <ui-stepper label="Modifikator" [value]="rolls.modifier()" [signed]="true"
        (valueChange)="rolls.step($event > rolls.modifier() ? 1 : -1)" />
      <span class="ui-mod__hint">gilt für den nächsten Wurf</span>
    </div>
  `,
  styleUrl: './roll-modifier.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiRollModifierComponent {
  protected readonly rolls = inject(CheckRollService);
}
