import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';

export interface FilterChip {
  key: string;
  label: string;
  count: number;
}

/**
 * Chips with counts above a list: "Alle" or one of the groups. One line that
 * scrolls sideways on phones. docs/design/components/NoteCard, RuleBrowser.
 */
@Component({
  selector: 'ui-filter-chips',
  template: `
    <div class="ui-filter-chips" role="group" [attr.aria-label]="label()">
      <button type="button" class="te-chip" [attr.aria-pressed]="selected() === null" (click)="selected.set(null)">
        Alle <small>{{ total() }}</small>
      </button>
      @for (chip of chips(); track chip.key) {
        <button type="button" class="te-chip" [attr.aria-pressed]="selected() === chip.key" (click)="selected.set(chip.key)">
          {{ chip.label }} <small>{{ chip.count }}</small>
        </button>
      }
    </div>
  `,
  styleUrl: './filter-chips.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiFilterChipsComponent {
  readonly label = input.required<string>();
  readonly chips = input.required<FilterChip[]>();
  readonly total = input.required<number>();
  /** The chosen chip's key; null is "Alle". */
  readonly selected = model<string | null>(null);
}
