import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { BehaviorSubject, combineLatest, from, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { faList, faPlus, faSkullCrossbones } from '@fortawesome/free-solid-svg-icons';

import { isDead, type Person } from '../../models/person';
import { PopoverService } from '../../../core/services/popover.service';
import { EditPersonComponent } from '../edit-person/edit-person.component';
import { PeopleService } from '../../services/people.service';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';



@Component({
  selector: 'app-list',
  templateUrl: './list.component.html',
  styleUrls: ['./list.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class ListComponent implements OnInit {
  private peopleService = inject(PeopleService);
  private popover = inject(PopoverService);

  faList = faList;
  faPlus = faPlus;
  faSkullCrossbones = faSkullCrossbones;
  filteredPeople$: Observable<Person[]>;
  filterText: BehaviorSubject<string>;
  initialFilterText: string;
  showAsList = false;
  showDead = false;
  showDead$: BehaviorSubject<boolean>;

  constructor() {
    this.initialFilterText = localStorage.getItem('people-filter') || '';
    this.showAsList = localStorage.getItem('people-show-as-list') === 'true';
    this.showDead = localStorage.getItem('people-show-dead') === 'true';
    this.showDead$ = new BehaviorSubject<boolean>(this.showDead);
    this.filterText = new BehaviorSubject<string>(this.initialFilterText);
    this.filteredPeople$ = combineLatest([
      this.peopleService.getPeople(),
      this.filterText,
      this.showDead$,
    ]).pipe(
      map(this.filterPeopleByText.bind(this)),
    );
  }

  ngOnInit(): void {
  }



  onFilterChanged(text: string) {
    localStorage.setItem('people-filter', text);
    this.filterText.next(text);
  }


  showAddDialog() {
    this.popover.showPopover('Neue Person', EditPersonComponent);
  }


  toggleShowDead() {
    this.showDead = !this.showDead;
    this.showDead$.next(this.showDead);
    localStorage.setItem('people-show-dead', this.showDead.toString());
  }


  toggleDisplayStyle() {
    this.showAsList = !this.showAsList;
    localStorage.setItem('people-show-as-list', this.showAsList.toString());
  }


  private filterPeopleByText(data: [Person[], string, boolean]): Person[] {
    const [people, text, showDead] = data;
    const query = parseFilterQuery(text);
    return people.filter((person) => (
      matchesFilterQuery(query, [person.name, person.title, person.race, person.culture, ...(person.tags ?? [])])
      && (!isDead(person) || showDead)
    ));
  }
}
