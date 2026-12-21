import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';

/** "+3", "−2" (U+2212), "0". */
const signed = (value: number): string => value > 0 ? `+${value}` : value < 0 ? `−${-value}` : '0';

/** − / value / + (te-step), for the roll modifier and TP ±. docs/design/components/Button. */
@Component({
  selector: 'ui-stepper',
  templateUrl: './stepper.component.html',
  styleUrl: './stepper.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiStepperComponent {
  readonly value = input.required<number>();
  readonly label = input.required<string>();
  readonly min = input<number>();
  readonly max = input<number>();
  /** Shows "+3" rather than "3". */
  readonly signed = input(false);
  readonly valueChange = output<number>();

  protected readonly shown = computed(() => this.signed() ? signed(this.value()) : String(this.value()));
  protected readonly atMin = computed(() => this.min() !== undefined && this.value() <= this.min()!);
  protected readonly atMax = computed(() => this.max() !== undefined && this.value() >= this.max()!);
}
