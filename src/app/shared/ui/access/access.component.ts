import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs/operators';

import { AccessStateService } from '../../services/access-state.service';
import { AuthService } from '../../../core/services/auth.service';
import { IconComponent } from '../../icon/icon.component';
import type { IconName } from '../../icon/icons';
import type { AccessControlledItem } from '../../../core/models/access-controlled-item';

/**
 * Who can see one item (an info entry, a note), by icon and colour; opens the
 * access form. Shown to the item's creator and the GM, who may change it.
 * docs/design/components/AccessIndicator.
 */
@Component({
  selector: 'ui-access',
  imports: [IconComponent],
  template: `
    @if (canEdit() && access(); as access) {
      <button type="button" class="ui-access ui-access--{{ access.state }}" [attr.data-icon]="icon()"
        [attr.aria-label]="label()" [title]="label()" (click)="edit($event)">
        <app-icon [name]="icon()" />
      </button>
    }
  `,
  styleUrl: './access.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiAccessComponent {
  private readonly accessState = inject(AccessStateService);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });

  readonly item = input.required<AccessControlledItem>();

  protected readonly access = toSignal(
    toObservable(this.item).pipe(switchMap(item => this.accessState.watch(item))),
  );
  protected readonly canEdit = computed(() => {
    const user = this.user();
    return !!user && (user.isGM || user.id === this.item().owner);
  });
  protected readonly icon = computed<IconName>(() => {
    const state = this.access()?.state;
    return state === 'all' ? 'eye' : state === 'some' ? 'users' : 'lock';
  });
  protected readonly label = computed(() => {
    const access = this.access();
    if (access?.state === 'all') {
      return 'Für alle sichtbar';
    }
    if (access?.state === 'some') {
      return `Sichtbar für: ${access.sharedWith.join(', ')}`;
    }
    return 'Nur du und die Spielleitung';
  });

  edit(event: MouseEvent): void {
    event.stopPropagation();
    this.accessState.edit(this.item());
  }
}
