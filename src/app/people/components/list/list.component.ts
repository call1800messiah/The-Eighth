import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { BehaviorSubject, combineLatest, Observable, map } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { LiveSessionService } from '../../../core/services/live-session.service';
import { ToastService } from '../../../core/services/toast.service';
import { FlowService } from '../../../flow/services/flow.service';
import { canSee, visibleName } from '../../person-access';
import { isDead, type Person } from '../../models/person';
import { PeopleService } from '../../services/people.service';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';

@Component({
  selector: 'app-list',
  templateUrl: './list.component.html',
  styleUrl: './list.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ListComponent {
  readonly auth = inject(AuthService);
  readonly live = inject(LiveSessionService).live;
  private flow = inject(FlowService);
  private toast = inject(ToastService);
  private peopleService = inject(PeopleService);
  readonly canSee = canSee;
  readonly visibleName = visibleName;
  readonly isDead = isDead;
  creating = false;
  readonly tags$ = this.peopleService.getPeople().pipe(map(people => {
    const counts = new Map<string, number>();
    for (const person of people) {
      for (const tag of person.tags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.keys()].sort((a, b) => counts.get(b) - counts.get(a)).slice(0, 3);
  }));

  async addToFlow(flowId: string, personId: string): Promise<void> {
    const saved = await this.flow.addItem(flowId, { type: 'person', personId });
    this.toast.show(saved ? 'Zum Ablauf hinzugefügt.' : 'Hinzufügen ist fehlgeschlagen.');
  }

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
      this.auth.user$,
    ]).pipe(
      map(([people, text, dead, user]) => this.filterPeopleByText([people, text, dead], user)),
    );
  }

  toggleTag(tag: string): void {
    this.onFilterChanged(this.filterText.value === tag ? '' : tag);
  }

  onFilterChanged(text: string) {
    localStorage.setItem('people-filter', text);
    this.filterText.next(text);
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


  private filterPeopleByText(data: [Person[], string, boolean], user = this.auth.user): Person[] {
    const [people, text, showDead] = data;
    const query = parseFilterQuery(text);
    return people.filter((person) => (
      matchesFilterQuery(query, [
        visibleName(user, person), canSee(user, person, 'viewTitle') ? person.title : '',
        canSee(user, person, 'viewLocation') ? person.location?.name : '',
        person.profession, person.race, person.culture, ...(person.tags ?? []),
      ])
      && (!isDead(person) || showDead)
    ));
  }
}
