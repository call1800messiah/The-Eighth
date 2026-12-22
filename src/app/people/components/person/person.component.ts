import { ChangeDetectionStrategy, Component, Input, OnDestroy, OnInit, ViewChildren, QueryList, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { map, Observable, of, Subscription, switchMap } from 'rxjs';
import type { Achievement } from '../../../achievements/models/achievement';
import { AchievementService } from '../../../achievements/services/achievement.service';
import type { Person } from '../../models';
import type { Info } from '../../../shared';
import { PopoverService } from '../../../core/services/popover.service';
import { DataService } from '../../../core/services/data.service';
import { InfoType } from '../../../core/enums/info-type.enum';
import { ConfigService } from '../../../core/services/config.service';
import { PeopleService } from '../../services/people.service';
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
  targets$: ReturnType<TagTargetService['getTargetMap']>;
  openId: string | null = null;
  readonly images = inject(EntityImagesService);
  readonly relativeTypes = PeopleService.relativeTypes;
  readonly categories = Object.entries(ConfigService.infoTypes).map(([key, label]) => ({ type: Number(key), label }));
  readonly canSee = canSee;
  readonly visibleName = visibleName;
  readonly canEditInfo = (info: Info) => !!this.auth.user && (this.auth.user.isGM || this.auth.user.id === info.owner);
  @ViewChildren(UiInfoWidgetComponent) widgets: QueryList<UiInfoWidgetComponent>;
  @Input() entityId?: string;
  achievements$: Observable<Achievement[]> | null = null;
  infos$: Observable<Map<InfoType, Info[]>>;
  photos$: ReturnType<EntityImagesService['watchAll']>;
  person: Person;
  tab = 'Informationen';
  editing = false;
  private personSub: Subscription;

  ngOnInit(): void {
    const ids = this.entityId ? of(this.entityId) : this.route.paramMap.pipe(map(params => params.get('id')));
    this.personSub = ids.pipe(switchMap(id => {
      this.person = null;
      this.openId = null;
      this.tab = 'Informationen';
      this.editing = false;
      return this.people.getPersonById(id);
    })).subscribe(person => {
      if (person && person.id !== this.person?.id) {
        this.infos$ = this.data.getInfos(person.id, PeopleService.collection);
        this.photos$ = this.images.watchAll('person', person.id);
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
