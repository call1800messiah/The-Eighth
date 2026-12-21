import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { EMPTY } from 'rxjs';
import { distinctUntilChanged, map, switchMap } from 'rxjs/operators';

import { AccessState, AccessStateService } from '../../services/access-state.service';
import { AuthService } from '../../../core/services/auth.service';
import { IconComponent } from '../../icon/icon.component';
import type { IconName } from '../../icon/icons';
import type { AccessControlledItem } from '../../../core/models/access-controlled-item';

const sameItem = (a: AccessControlledItem, b: AccessControlledItem) =>
  a.id === b.id && a.owner === b.owner && a.collection === b.collection;

/**
 * Who can see one item (an info entry, a note), by icon and colour; opens the
 * access form. Shown to the item's creator and the GM, who may change it;
 * for anyone else it queries nothing. docs/design/components/AccessIndicator.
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

  protected readonly canEdit = computed(() => {
    const user = this.user();
    return !!user && (user.isGM || user.id === this.item().owner);
  });
  // A list re-built from a realtime re-fetch passes new objects for the same
  // item; only a different item (or owner) needs a new watch.
  // One value, so a new item and a new viewer never arrive as a stale pair.
  private readonly target = computed(() => ({ item: this.item(), canEdit: this.canEdit() }));
  protected readonly access = toSignal<AccessState | undefined>(
    toObservable(this.target).pipe(
      distinctUntilChanged((a, b) => a.canEdit === b.canEdit && sameItem(a.item, b.item)),
      switchMap(({ item, canEdit }) => canEdit ? this.accessState.watch(item) : EMPTY),
      map(state => state as AccessState | undefined),
    ),
  );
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
    const mine = this.user()?.id === this.item().owner;
    return mine || !access?.ownerName
      ? 'Nur du und die Spielleitung'
      : `Nur ${access.ownerName} und die Spielleitung`;
  });

  edit(event: MouseEvent): void {
    event.stopPropagation();
    this.accessState.edit(this.item());
  }
}
