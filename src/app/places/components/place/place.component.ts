import { Component, Input, OnDestroy, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { Observable, of, Subscription } from 'rxjs';
import { switchMap } from 'rxjs/operators';
import { faBars } from '@fortawesome/free-solid-svg-icons';

import type { Place } from '../../models/place';
import type { Info } from '../../../shared/models/info';
import type { Menu } from '../../../shared/models/menu';
import { PopoverService } from '../../../core/services/popover.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PlaceService } from '../../services/place.service';
import { InfoType } from '../../../core/enums/info-type.enum';
import { ConfigService } from '../../../core/services/config.service';
import { EditInfoComponent } from '../../../shared/components/edit-info/edit-info.component';
import { EditImageComponent } from '../../../shared/components/edit-image/edit-image.component';
import type { EditImageProps } from '../../../shared/models/edit-image-props';
import { EditPlaceComponent } from '../edit-place/edit-place.component';
import { EditAccessComponent } from '../../../shared/components/edit-access/edit-access.component';



@Component({
  selector: 'app-place',
  templateUrl: './place.component.html',
  styleUrls: ['./place.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class PlaceComponent implements OnInit, OnDestroy {
  private popover = inject(PopoverService);
  private route = inject(ActivatedRoute);
  private navigation = inject(NavigationService);
  private placeService = inject(PlaceService);

  @Input() entityId?: string; // Optional input for embedded usage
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
        action: this.editPlace.bind(this),
        restricted: true,
      },
      {
        label: 'Zugriff regeln',
        action: this.editAccess.bind(this),
        restricted: true,
      },
      {
        label: 'Neue Info',
        action: this.addDetail.bind(this)
      }
    ]
  };
  menuOpen = false;
  place: Place;
  placeTypes = PlaceService.placeTypes;
  private subscription: Subscription;

  constructor() {
    this.subscription = new Subscription();
  }

  ngOnInit(): void {
    // Support both routed and embedded usage
    const idSource$ = this.entityId
      ? of(this.entityId)
      : this.route.paramMap.pipe(switchMap(params => of(params.get('id'))));

    this.subscription.add(
      idSource$.pipe(
        switchMap(id => this.placeService.getPlaceById(id)),
      ).subscribe((place) => {
        if (place) {
          this.place = place;
          // Only set page label when used in routed context
          if (!this.entityId) {
            this.navigation.setPageLabel(this.place.name, '/places');
          }
          this.infos$ = this.placeService.getPlaceInfos(this.place.id);
        }
      })
    );
  }

  ngOnDestroy() {
    this.subscription.unsubscribe();
  }



  editDetail(info: Info) {
    this.popover.showPopover('Info editieren', EditInfoComponent, {
      collection: PlaceService.collection,
      info,
      parentId: this.place.id,
    });
  }


  toggleMenu(e) {
    e.preventDefault();
    this.menuOpen = !this.menuOpen;
  }


  private addDetail() {
    this.popover.showPopover('Neue Info', EditInfoComponent, {
      collection: PlaceService.collection,
      parentId: this.place.id
    });
  }


  private editAccess() {
    this.popover.showPopover('Zugriff regeln', EditAccessComponent, {
      collection: PlaceService.collection,
      documentId: this.place.id,
    });
  }


  private editImage() {
    this.popover.showPopover<EditImageProps>('Bild ändern', EditImageComponent, {
      target: { entityType: 'place', entityId: this.place.id, role: 'cover', kind: 'location' },
      cropperSettings: ConfigService.imageSettings.place,
      imageUrl: this.place.image ?? undefined,
      imageId: this.place.imageId,
    });
  }


  private editPlace() {
    this.popover.showPopover(this.place.name, EditPlaceComponent, this.place);
  }
}
