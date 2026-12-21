import { ChangeDetectionStrategy, Component, input, output, signal } from '@angular/core';

import { IconComponent } from '../../icon/icon.component';
import type { InfoType } from '../../../core/enums/info-type.enum';

export interface InfoCategory {
  type: InfoType;
  label: string;
}

/**
 * "Eintrag hinzufügen" where a category has no widget yet (empty categories
 * are invisible): picks the category of the new entry.
 */
@Component({
  selector: 'ui-info-add',
  imports: [IconComponent],
  template: `
    <button type="button" class="te-add" [attr.aria-expanded]="open()" (click)="open.set(!open())">
      <app-icon name="plus" /> Eintrag hinzufügen
    </button>
    @if (open()) {
      <div class="ui-info-add__menu" role="menu">
        @for (category of categories(); track category.type) {
          <button type="button" class="te-btn te-btn--ghost te-btn--sm" role="menuitem" (click)="choose(category.type)">
            {{ category.label }}
          </button>
        }
      </div>
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-2); }
    .ui-info-add__menu { display: flex; flex-wrap: wrap; gap: var(--space-1); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiInfoAddComponent {
  readonly categories = input.required<InfoCategory[]>();
  readonly pick = output<InfoType>();

  protected readonly open = signal(false);

  choose(type: InfoType): void {
    this.open.set(false);
    this.pick.emit(type);
  }
}
