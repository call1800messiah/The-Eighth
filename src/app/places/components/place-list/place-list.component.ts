import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs/operators';

import { AuthService } from '../../../core/services/auth.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PopoverService } from '../../../core/services/popover.service';
import { filterTree } from '../../../shared/ui/tree/tree-node';
import { readSetting, storeSetting } from '../../../shared/utils/stored-setting';
import { placeNodes } from '../../place-nodes';
import { PlaceService } from '../../services/place.service';
import { EditPlaceComponent } from '../edit-place/edit-place.component';

const FILTER = 'places-filter';

/** Orte: every place the viewer can see, nested as they lie in each other. */
@Component({
  selector: 'app-place-list',
  templateUrl: './place-list.component.html',
  styleUrl: './place-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class PlaceListComponent {
  private readonly popover = inject(PopoverService);

  private readonly isGM = toSignal(inject(AuthService).user$.pipe(map(user => !!user?.isGM)), { initialValue: false });
  private readonly placeService = inject(PlaceService);
  private readonly places = toSignal(this.placeService.getPlaces(), { initialValue: [] });
  protected readonly filter = signal(readSetting(FILTER));
  protected readonly nodes = computed(() => placeNodes(this.places(), this.isGM()));
  protected readonly empty = computed(() => !filterTree(this.nodes(), this.filter()).length);

  protected readonly emptyText = computed(() =>
    !this.placeService.loaded() ? 'Lädt …'
      : this.filter().trim() ? 'Kein Ort passt zum Filter.' : 'Noch keine Orte.');

  constructor() {
    inject(NavigationService).setPageLabel('Orte');
  }

  setFilter(text: string): void {
    this.filter.set(text);
    storeSetting(FILTER, text);
  }

  add(): void {
    this.popover.showPopover('Neuer Ort', EditPlaceComponent, {});
  }
}
