import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';

import { CheckRollService, formatModifier } from '../../services/check-roll.service';

/** The Held panel's "Letzter Wurf": the last value roll, its dice and outcome. */
@Component({
  selector: 'ui-last-roll',
  template: `
    @if (roll(); as roll) {
      <div class="ui-last">
        <span class="ui-last__label">Letzter Wurf</span>
        <span class="ui-last__name">{{ roll.title }}</span>
        <span class="ui-last__dice">{{ roll.dice }}</span>
        <span class="ui-last__outcome" [class.ui-last__outcome--success]="roll.success">{{ roll.outcome }}</span>
      </div>
    }
  `,
  styleUrl: './last-roll.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiLastRollComponent {
  private readonly rolls = inject(CheckRollService);

  protected readonly roll = computed(() => {
    const last = this.rolls.lastRoll();
    if (!last) {
      return null;
    }
    const parts = last.text.split(' · ');
    return {
      title: [last.name, formatModifier(last.modifier)].filter(Boolean).join(' '),
      dice: last.dice.join(' · '),
      outcome: parts[parts.length - 1],
      success: last.success,
    };
  });
}
