import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';

import type { Place } from '../../models/place';
import { PlaceType } from '../../models/place-type.enum';
import type { PopoverChild } from '../../../shared';
import { branchIds } from '../../../shared/ui/tree/tree-node';
import { PlaceService } from '../../services/place.service';

/** The place to edit; without an id a new one, which may name its parent. */
export type EditPlaceProps = Partial<Place>;

/** A place's own values: in its page's header, or in the panel for a new one. */
@Component({
  selector: 'app-edit-place',
  templateUrl: './edit-place.component.html',
  styleUrl: './edit-place.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class EditPlaceComponent implements OnInit, PopoverChild {
  private readonly placeService = inject(PlaceService);

  @Input() props: EditPlaceProps = {};
  @Output() dismissPopover = new EventEmitter<boolean>();

  protected readonly placeTypes = Object.entries(PlaceService.placeTypes)
    .map(([key, label]) => ({ key, label }))
    .sort((a, b) => a.label.localeCompare(b.label, 'de'));
  protected readonly typeLabels = PlaceService.placeTypes;
  private readonly placeId = signal<string | undefined>(undefined);
  private readonly places = toSignal(this.placeService.getPlaces(), { initialValue: [] });
  /** Not the place itself or anything in it. */
  protected readonly parents = computed(() => {
    const own = this.placeId() ? branchIds(this.places(), this.placeId()!) : new Set<string>();
    return this.places().filter(place => !own.has(place.id));
  });
  protected readonly saving = signal(false);
  protected readonly error = signal(false);

  readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: Validators.required }),
    inhabitants: new FormControl('', { nonNullable: true }),
    parentId: new FormControl<string | null>(null),
    type: new FormControl<PlaceType>(PlaceType.Place, { nonNullable: true, validators: Validators.required }),
  });

  ngOnInit(): void {
    const { id, name, inhabitants, parent, type } = this.props;
    this.placeId.set(id);
    this.form.reset({ name: name ?? '', inhabitants: inhabitants ?? '', parentId: parent?.id ?? null, type: type ?? PlaceType.Place });
  }

  async save(): Promise<void> {
    if (this.form.invalid || this.saving()) return;
    this.saving.set(true);
    this.error.set(false);
    const { success } = await this.placeService.store(this.form.getRawValue() as Partial<Place>, this.props.id);
    this.saving.set(false);
    if (success) this.dismissPopover.emit(true);
    else this.error.set(true);
  }
}
