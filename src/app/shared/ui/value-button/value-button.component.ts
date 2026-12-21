import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

/**
 * A value that rolls when tapped (te-value): a talent value inline, or an
 * attribute as a tile with its short code above. docs/design/components/Button.
 */
@Component({
  selector: 'ui-value-button',
  templateUrl: './value-button.component.html',
  styleUrl: './value-button.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiValueButtonComponent {
  readonly value = input.required<number | string>();
  /** What is rolled, for the screen reader: "<label> würfeln, Wert <value>". */
  readonly label = input.required<string>();
  readonly caption = input<string>();
  readonly layout = input<'inline' | 'tile'>('inline');
  readonly roll = output<void>();
}
