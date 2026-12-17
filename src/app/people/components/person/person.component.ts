import { Component, Input, OnDestroy, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { faBars } from '@fortawesome/free-solid-svg-icons';
import { from, Observable, of, Subscription } from 'rxjs';
import { switchMap } from 'rxjs/operators';

import type { AuthUser } from '../../../auth/models/auth-user';
import type { Achievement } from '../../../achievements/models/achievement';
import { AchievementService } from '../../../achievements/services/achievement.service';
import type { EditSceneProps, Person } from '../../models';
import type { TaggedImage } from '../../../core/models/image';
import type {
  EditAccessProps,
  EditAttributeProps,
  EditImageProps,
  EditInfoProps,
  Info,
  Menu,
} from '../../../shared';
import { EditPersonComponent } from '../edit-person/edit-person.component';
import { PopoverService } from '../../../core/services/popover.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { DataService } from '../../../core/services/data.service';
import { EditImageComponent } from '../../../shared/components/edit-image/edit-image.component';
import { InfoType } from '../../../core/enums/info-type.enum';
import { EditInfoComponent } from '../../../shared/components/edit-info/edit-info.component';
import { EditAttributeComponent } from '../../../shared/components/edit-attribute/edit-attribute.component';
import { ConfigService } from '../../../core/services/config.service';
import { PeopleService } from '../../services/people.service';
import { AuthService } from '../../../core/services/auth.service';
import { EditAccessComponent } from '../../../shared/components/edit-access/edit-access.component';
import { EditTagsComponent } from '../../../shared/components/edit-tags/edit-tags.component';
import type { EditTagsProps } from '../../../shared/models/edit-tags-props';
import { EditCapabilityComponent } from '../edit-capability/edit-capability.component';
import { ImageService } from '../../../core/services/image.service';
import { EditSceneComponent } from '../edit-scene/edit-scene.component';



@Component({
  selector: 'app-person',
  templateUrl: './person.component.html',
  styleUrls: ['./person.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class PersonComponent implements OnInit, OnDestroy {
  private achievementService = inject(AchievementService);
  private auth = inject(AuthService);
  private data = inject(DataService);
  private images = inject(ImageService);
  private navigation = inject(NavigationService);
  private peopleService = inject(PeopleService);
  private popover = inject(PopoverService);
  private route = inject(ActivatedRoute);

  @Input() entityId?: string; // Optional input for embedded usage
  achievements$: Observable<Achievement[]> | null = null;
  faBars = faBars;
  infos$: Observable<Map<InfoType, Info[]>>;
  menu: Menu = {
    actions: [
      {
        label: 'Bild ändern',
        action: this.editImage.bind(this),
        restricted: true,
      },
      {
        label: 'Daten ändern',
        action: this.editPerson.bind(this),
        restricted: true,
      },
      {
        label: 'Neues Attribut',
        action: this.addAttribute.bind(this),
        restricted: true,
      },
      {
        label: 'Neue Fähigkeit',
        action: this.addCapability.bind(this),
        restricted: true,
      },
      {
        label: 'Banner ändern',
        action: this.editBanner.bind(this),
        restricted: true,
      },
      {
        label: 'Tags ändern',
        action: this.editTags.bind(this),
        restricted: true,
      },
      {
        label: 'Zugriff regeln',
        action: this.editAccess.bind(this),
        restricted: true,
      },
      {
        label: 'Szene hinzufügen',
        action: this.addScene.bind(this),
      },
      {
        label: 'Neue Info',
        action: this.addDetail.bind(this)
      }
    ],
  };
  menuOpen = false;
  person: Person;
  person$: Observable<Person>;
  relativeTypes = PeopleService.relativeTypes;
  scenes$: Observable<TaggedImage[]>;
  user: AuthUser;
  private personSub: Subscription;

  constructor() {
    this.user = this.auth.user;
  }

  ngOnInit(): void {
    // Support both routed and embedded usage
    const idSource$ = this.entityId
      ? of(this.entityId)
      : this.route.paramMap.pipe(switchMap(params => of(params.get('id'))));

    this.personSub = idSource$.pipe(
      switchMap(id => {
        return this.person$ = this.peopleService.getPersonById(id);
      }),
    ).subscribe((person) => {
      if (person) {
        this.person = person;
        // Only set page label when used in routed context
        if (!this.entityId) {
          this.navigation.setPageLabel(this.isOwnerOrCan('viewName') ? person.name : person.name.split(' ')[0], '/people');
        }
        this.infos$ = this.data.getInfos(this.person.id, PeopleService.collection);
        this.scenes$ = this.images.watchTagged('person', this.person.id, 'scene');
        this.achievements$ = person.pc
          ? this.achievementService.getAchievementsForPerson(this.person.id)
          : null;
      }
    });
  }

  ngOnDestroy() {
    this.personSub.unsubscribe();
  }



  editDetail(info: Info) {
    this.popover.showPopover<EditInfoProps>('Info editieren', EditInfoComponent, {
      collection: PeopleService.collection,
      info,
      parentId: this.person.id,
    });
  }


  hasRelatives(): boolean {
    return Object.keys(this.person.relatives).length > 0;
  }


  isOwnerOrCan(access: string): boolean {
    return this.user && (this.user.isGM || this.user[access] || this.user.id === this.person.owner);
  }


  toggleMenu(e) {
    e.preventDefault();
    this.menuOpen = !this.menuOpen;
  }


  private addAttribute() {
    this.popover.showPopover<EditAttributeProps>('Neuer Wert', EditAttributeComponent, {
      personId: this.person.id,
      filterAttributes$: from([this.person.attributes ? this.person.attributes.map((att) => att.type) : []]),
    });
  }


  private addCapability() {
    this.popover.showPopover('Fähigkeit hinzufügen', EditCapabilityComponent, { person: this.person });
  }


  private addDetail() {
    this.popover.showPopover<EditInfoProps>('Neue Info', EditInfoComponent, {
      collection: PeopleService.collection,
      parentId: this.person.id
    });
  }


  private addScene() {
    this.popover.showPopover<EditSceneProps>('Szene hinzufügen', EditSceneComponent, {
      personId: this.person.id,
    });
  }


  private editAccess() {
    this.popover.showPopover<EditAccessProps>('Zugriff regeln', EditAccessComponent, {
      collection: PeopleService.collection,
      documentId: this.person.id,
    });
  }


  private editBanner() {
    this.popover.showPopover<EditImageProps>('Banner ändern', EditImageComponent, {
      target: { entityType: 'person', entityId: this.person.id, role: 'banner', kind: 'banner' },
      cropperSettings: ConfigService.imageSettings.banner,
      imageUrl: this.person.banner ?? undefined,
      imageId: this.person.bannerId,
    });
  }


  private editImage() {
    this.popover.showPopover<EditImageProps>('Bild ändern', EditImageComponent, {
      target: { entityType: 'person', entityId: this.person.id, role: 'portrait', kind: 'portrait' },
      cropperSettings: ConfigService.imageSettings.person,
      imageUrl: this.person.image ?? undefined,
      imageId: this.person.imageId,
    });
  }


  private editPerson() {
    this.popover.showPopover(this.person.name, EditPersonComponent, this.person);
  }


  private editTags() {
    const personId = this.person.id;
    const previous = this.person.tags || [];
    const props: EditTagsProps = {
      tags: previous,
      save: (tags) => this.peopleService.storeTags(personId, previous, tags),
    };
    this.popover.showPopover('Tags editieren', EditTagsComponent, props);
  }
}
