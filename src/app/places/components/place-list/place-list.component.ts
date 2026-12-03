import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { BehaviorSubject, combineLatest, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { faPlus } from '@fortawesome/free-solid-svg-icons';

import type { Place } from '../../models/place';
import { PopoverService } from '../../../core/services/popover.service';
import { EditPlaceComponent } from '../edit-place/edit-place.component';
import { PlaceService } from '../../services/place.service';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';



@Component({
  selector: 'app-place-list',
  templateUrl: './place-list.component.html',
  styleUrls: ['./place-list.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class PlaceListComponent implements OnInit {
  private placeService = inject(PlaceService);
  private popover = inject(PopoverService);

  filteredPlaces$: Observable<Place[]>;
  faPlus = faPlus;
  filterText: BehaviorSubject<string>;
  initialFilterText: string;
  places$: Observable<Place[]>;

  constructor() {
    this.initialFilterText = localStorage.getItem('places-filter') || '';
    this.filterText = new BehaviorSubject<string>(this.initialFilterText);
    this.filteredPlaces$ = combineLatest([
      this.placeService.getPlaces(),
      this.filterText,
    ]).pipe(
      map(this.filterPlacesByText),
    );
    this.places$ = this.placeService.getPlaces().pipe(
      map((places) => places.filter((place) => !place.parent))
    );
  }

  ngOnInit(): void {
  }



  onFilterChanged(text: string) {
    localStorage.setItem('places-filter', text);
    this.filterText.next(text);
  }


  showAddDialog() {
    this.popover.showPopover('Neuer Ort', EditPlaceComponent);
  }


  private filterPlacesByText(data): Place[] {
    const [places, text] = data;
    const query = parseFilterQuery(text);
    return places.filter((place) => matchesFilterQuery(query, [place.name]));
  }
}
