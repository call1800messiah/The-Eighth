import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, ViewChildren, QueryList, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { map, Observable, Subscription, switchMap, tap } from 'rxjs';
import type { Achievement } from '../../../achievements/models/achievement';
import { AchievementService } from '../../../achievements/services/achievement.service';
import type { Person } from '../../models';
import type { Info } from '../../../shared';
import type { GalleryImage } from '../../../core/models/gallery-image';
import { ROLE_LABELS } from '../../../core/models/image';
import { PopoverService } from '../../../core/services/popover.service';
import { DataService } from '../../../core/services/data.service';
import { InfoType } from '../../../core/enums/info-type.enum';
import { ConfigService } from '../../../core/services/config.service';
import { PeopleService } from '../../services/people.service';
import { PersonPinsService } from '../../services/person-pins.service';
import { ToastService } from '../../../core/services/toast.service';
import { AuthService } from '../../../core/services/auth.service';
import { TagTargetService } from '../../../core/services/tag-target.service';
import { EntityImagesService } from '../../../shared/services/entity-images.service';
import { UiImagePickerComponent } from '../../../shared/ui/image-picker/image-picker.component';
import { UiInfoWidgetComponent } from '../../../shared/ui/info-widget/info-widget.component';
import { canSee, visibleName } from '../../person-access';

@Component({
  selector: 'app-person',
  templateUrl: './person.component.html',
  styleUrl: './person.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class PersonComponent implements OnInit, OnDestroy {
  private achievementService = inject(AchievementService);
  readonly auth = inject(AuthService);
  private data = inject(DataService);
  readonly people = inject(PeopleService);
  private popover = inject(PopoverService);
  private route = inject(ActivatedRoute);
  private readonly tags = inject(TagTargetService);
  private readonly pins = inject(PersonPinsService);
  private readonly toast = inject(ToastService);
  /** Whom the viewer pinned to their Übersicht. */
  readonly pinned$ = this.pins.watch();
  targets$: ReturnType<TagTargetService['getTargetMap']>;
  openId: string | null = null;
  readonly images = inject(EntityImagesService);
  readonly relativeTypes = PeopleService.relativeTypes;
  readonly categories = Object.entries(ConfigService.infoTypes).map(([key, label]) => ({ type: Number(key), label }));
  /** The pill on the person's own portrait and banner. */
  readonly roleOf = (image: GalleryImage) => image.links
    .filter(link => link.entityType === 'person' && link.entityId === this.person?.id)
    .map(link => ROLE_LABELS[link.role]).find(Boolean) ?? null;
  readonly canSee = canSee;
  readonly visibleName = visibleName;
  readonly canEditInfo = (info: Info) => !!this.auth.user && (this.auth.user.isGM || this.auth.user.id === info.owner);
  @ViewChildren(UiInfoWidgetComponent) widgets: QueryList<UiInfoWidgetComponent>;
  achievements$: Observable<Achievement[]> | null = null;
  infos$: Observable<Map<InfoType, Info[]>>;
  photos$: ReturnType<EntityImagesService['watchAll']>;
  person: Person;
  /** The people have loaded and this one is not among them. */
  missing = false;
  tab = 'Informationen';
  /** Tabs opened once stay in the page, hidden, so an open form keeps its input. */
  readonly opened = new Set<string>();
  editing = false;
  private personSub: Subscription;

  ngOnInit(): void {
    const ids = this.route.paramMap.pipe(map(params => params.get('id')));
    this.personSub = ids.pipe(switchMap(id => {
      this.person = null;
      this.openId = null;
      this.tab = 'Informationen';
      this.opened.clear();
      this.missing = false;
      this.editing = false;
      return this.people.getPersonById(id);
    })).subscribe(person => {
      this.missing = !person && this.people.loaded();
      if (person && person.id !== this.person?.id) {
        this.openLinkedTab();
        this.infos$ = this.data.getInfos(person.id, PeopleService.collection);
        this.loadPhotos(person.id);
      }
      if (person?.id !== this.person?.id || person?.pc !== this.person?.pc) {
        this.achievements$ = person?.pc ? this.achievementService.getAchievementsForPerson(person.id) : null;
      }
      this.person = person;
    });
  }

  ngOnDestroy(): void {
    this.personSub.unsubscribe();
  }

  selectTab(tab: string): void {
    this.tab = tab;
    this.opened.add(tab);
  }

  /** `?tab=Werte` and `?tab=Kampf`, linked from the Übersicht. */
  private openLinkedTab(): void {
    const tab = this.route.snapshot.queryParamMap?.get('tab');
    if (tab === 'Werte' || tab === 'Kampf') this.selectTab(tab);
  }

  async togglePin(id: string, pinned: boolean): Promise<void> {
    if (!await this.pins.toggle(id, pinned)) this.toast.show('Anheften ist fehlgeschlagen.');
  }

  loadPhotos(id: string): void {
    this.photos$ = this.images.watchAll('person', id).pipe(tap(({ images }) => {
      // Forget an open image that is gone, or it would open again by itself.
      if (this.openId && this.imageIndex(images) < 0) {
        this.openId = null;
      }
    }));
  }

  addInfo(type: InfoType): void {
    this.widgets.find(widget => widget.type() === type)?.add();
  }

  pick(role: 'portrait' | 'banner'): void {
    this.popover.showPopover(role === 'portrait' ? 'Porträt wählen' : 'Banner wählen', UiImagePickerComponent, {
      entityType: 'person', entityId: this.person.id, role,
      currentId: role === 'portrait' ? this.person.imageId : this.person.bannerId,
    });
  }

  openImage(id: string): void {
    this.targets$ ??= this.tags.getTargetMap();
    this.openId = id;
  }

  imageIndex(images: { id: string }[]): number {
    return images.findIndex(image => image.id === this.openId);
  }
}
