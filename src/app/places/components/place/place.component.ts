import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked, viewChildren } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { of } from 'rxjs';
import { map, startWith, switchMap } from 'rxjs/operators';

import type { InfoType } from '../../../core/enums/info-type.enum';
import { AuthService } from '../../../core/services/auth.service';
import { ConfigService } from '../../../core/services/config.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PopoverService } from '../../../core/services/popover.service';
import { canSee, visibleName } from '../../../people/person-access';
import { PeopleService } from '../../../people/services/people.service';
import type { Info } from '../../../shared/models/info';
import { ImagePickerProps, UiImagePickerComponent } from '../../../shared/ui/image-picker/image-picker.component';
import { UiInfoWidgetComponent } from '../../../shared/ui/info-widget/info-widget.component';
import type { PageFact } from '../../../shared/ui/page-header/page-header.component';
import { ancestorsOf } from '../../../shared/ui/tree/tree-node';
import type { Place } from '../../models/place';
import { PlaceService } from '../../services/place.service';
import { EditPlaceComponent, EditPlaceProps } from '../edit-place/edit-place.component';

const link = (place: { id: string; name?: string }) => ({ label: place.name ?? '', link: `/places/${place.id}` });

/** One place: its image and facts, what is written about it, who is there. */
@Component({
  selector: 'app-place',
  templateUrl: './place.component.html',
  styleUrl: './place.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class PlaceComponent {
  private readonly navigation = inject(NavigationService);
  private readonly placeService = inject(PlaceService);
  private readonly popover = inject(PopoverService);

  protected readonly collection = PlaceService.collection;
  protected readonly categories = Object.entries(ConfigService.infoTypes)
    .map(([key, label]) => ({ type: Number(key) as InfoType, label }));

  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  private readonly people = toSignal(inject(PeopleService).getPeople(), { initialValue: [] });
  private readonly places = toSignal(this.placeService.getPlaces(), { initialValue: [] });
  private readonly id = toSignal(inject(ActivatedRoute).paramMap.pipe(map(params => params.get('id'))), { initialValue: null });

  protected readonly place = computed(() => this.places().find(place => place.id === this.id()) ?? null);
  /** The places have loaded and this one is not among them. */
  protected readonly missing = computed(() => !this.place() && this.placeService.loaded());
  protected readonly infos = toSignal(toObservable(this.id).pipe(
    switchMap(id => id ? this.placeService.getPlaceInfos(id).pipe(startWith(null)) : of(null)),
  ), { initialValue: null });

  protected readonly kind = computed(() => {
    const label = PlaceService.placeTypes[this.place()?.type];
    return label ? { label, variant: 'place' as const } : null;
  });
  protected readonly crumbs = computed(() => [
    { label: 'Orte', link: '/places' },
    ...(this.place() ? ancestorsOf(this.places(), this.place()!) : []).map(link),
  ]);
  protected readonly facts = computed<PageFact[]>(() => {
    const place = this.place();
    if (!place) return [];
    const parts = place.parts ?? [];
    return [
      ...(place.inhabitants ? [{ label: 'Einwohner', value: place.inhabitants }] : []),
      ...(place.parent?.name ? [{ label: 'Teil von', value: place.parent.name, links: [link(place.parent)] }] : []),
      { label: 'Enthält', value: 'keine weiteren Orte', links: parts.map(link) },
    ];
  });
  /** Who is here, as far as the viewer may know where someone is. */
  protected readonly present = computed(() => {
    const user = this.user();
    return this.people()
      .filter(person => person.location?.id === this.place()?.id && canSee(user, person, 'viewLocation'))
      .map(person => ({
        id: person.id,
        name: visibleName(user, person),
        about: (canSee(user, person, 'viewTitle') && person.title) || person.profession,
        image: person.imageThumb,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'));
  });

  protected readonly canEdit = computed(() => {
    const user = this.user();
    return !!user && (!!user.isGM || user.id === this.place()?.owner);
  });
  protected readonly canEditInfo = computed(() => {
    const user = this.user();
    return (info: Info) => !!user && (!!user.isGM || user.id === info.owner);
  });
  protected readonly editing = signal(false);
  private readonly widgets = viewChildren(UiInfoWidgetComponent);

  constructor() {
    effect(() => {
      this.id();
      untracked(() => this.editing.set(false));
    });
    effect(() => this.navigation.setPageLabel(this.place()?.name ?? 'Ort', '/places'));
  }

  addInfo(type: InfoType): void {
    this.widgets().find(widget => widget.type() === type)?.add();
  }

  addPart(place: Place): void {
    this.popover.showPopover<EditPlaceProps>(`Neuer Ort in ${place.name}`, EditPlaceComponent, {
      parent: { id: place.id, name: place.name },
    });
  }

  pickCover(place: Place): void {
    this.popover.showPopover<ImagePickerProps>('Titelbild wählen', UiImagePickerComponent, {
      entityType: 'place', entityId: place.id, role: 'cover', currentId: place.imageId,
    });
  }
}
