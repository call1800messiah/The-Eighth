import { ChangeDetectionStrategy, Component, inject } from '@angular/core';

import { CheckRollService } from '../../services/check-roll.service';

/** The Held panel's "Letzter Wurf": the last value roll, its dice and outcome. */
@Component({
  selector: 'ui-last-roll',
  template: `
    @if (roll(); as roll) {
      <div class="ui-last">
        <span class="ui-last__label">Letzter Wurf</span>
        <span class="ui-last__name">{{ roll.title }}</span>
        <span class="ui-last__dice">{{ roll.dice.join(' · ') }}</span>
        <span class="ui-last__outcome" [class.ui-last__outcome--success]="roll.success">{{ roll.outcome }}</span>
      </div>
    }
  `,
  styleUrl: './last-roll.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiLastRollComponent {
  protected readonly roll = inject(CheckRollService).lastRoll;
}
