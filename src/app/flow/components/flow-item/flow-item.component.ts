import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import type { EnrichedFlowItem } from '../../models';
import { entityIdOf } from '../../flow-choice';
import { LOOKUP_LABELS, lookupRoute } from '../../../core/models/lookup';
import { AuthService } from '../../../core/services/auth.service';
import type { InfoType } from '../../../core/enums/info-type.enum';
import { visibleName } from '../../../people/person-access';
import type { Info } from '../../../shared/models/info';
import { UiEntityViewComponent } from '../../../shared/ui/entity-view/entity-view.component';

/** One entry of the session document: a header that opens the reading view below it. */
@Component({
  selector: 'app-flow-item',
  templateUrl: './flow-item.component.html',
  styleUrl: './flow-item.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
  host: { '[class]': '"type-" + item().type' },
})
export class FlowItemComponent {
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });

  readonly item = input.required<EnrichedFlowItem>();
  readonly open = input(false);
  readonly dragEnabled = input(false);
  /** The entity's info entries from the page's shared watch; null while loading. */
  readonly infos = input<Map<InfoType, Info[]> | null>(null);
  readonly toggled = output<void>();
  readonly remove = output<void>();
  /** Whether something is being edited inside; the page keeps the item open and visible meanwhile. */
  readonly editingChange = output<boolean>();

  private readonly view = viewChild(UiEntityViewComponent);
  protected readonly editing = computed(() => !!this.view()?.editing());

  protected readonly isGM = computed(() => !!this.user()?.isGM);
  protected readonly id = computed(() => entityIdOf(this.item()));
  protected readonly badge = computed(() => LOOKUP_LABELS[this.item().type].one);
  protected readonly route = computed(() => lookupRoute({ type: this.item().type, id: this.id() }));
  protected readonly name = computed(() => {
    const item = this.item();
    if (!item.entity) return item.pending ? 'Lädt …' : 'Unbekanntes Element';
    if (item.type === 'person') return visibleName(this.user(), item.entity);
    return (item.type === 'note' ? item.entity.title : item.entity.name) || 'Unbenannt';
  });

  constructor() {
    let last = false;
    effect(() => {
      const editing = this.editing();
      if (editing !== last) {
        last = editing;
        this.editingChange.emit(editing);
      }
    });
  }
}
