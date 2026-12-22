import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { IconComponent } from '../../icon/icon.component';
import { UiValueButtonComponent } from '../value-button/value-button.component';

/**
 * One row of the values. `check`: a talent, spell or liturgy with three
 * check attributes, which rolls and can be pinned. `technique`: a combat
 * technique with BE. `value`: a skill without a check. Both show a static value. `plain`:
 * everything else, the level bold and details muted.
 */
export interface RuleRowView {
  id: string;
  name: string;
  kind: 'check' | 'technique' | 'value' | 'plain';
  /** "MU|KL|FF", or "BE-2" for a combat technique. */
  check?: string;
  value?: number | string;
  level?: string;
  details?: string;
}

/** docs/design/components/RuleRow. */
@Component({
  selector: 'ui-rule-row',
  imports: [IconComponent, UiValueButtonComponent],
  templateUrl: './rule-row.component.html',
  styleUrl: './rule-row.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiRuleRowComponent {
  readonly rule = input.required<RuleRowView>();
  readonly selected = input(false);
  readonly pinned = input(false);
  readonly canPin = input(true);
  readonly roll = output<void>();
  /** The new state: true to pin. */
  readonly pin = output<boolean>();
  readonly info = output<void>();
}
