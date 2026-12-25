import { ChangeDetectionStrategy, Component, OnDestroy, OnInit, inject } from '@angular/core';
import { BehaviorSubject, combineLatest, map, Subscription } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import { PeopleService } from '../../services/people.service';
import type { Person } from '../../models';
import { canSee, visibleName } from '../../person-access';

@Component({
  selector: 'app-person-selector',
  templateUrl: './person-selector.component.html',
  styleUrl: './person-selector.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class PersonSelectorComponent implements OnInit, OnDestroy {
  hero: Person | null = null;
  private readonly choice = new BehaviorSubject(localStorage.getItem('sidebar-selected-person'));
  private subscription: Subscription;
  private readonly options$ = combineLatest([inject(AuthService).user$, inject(PeopleService).getPeople()]).pipe(
    map(([user, people]) => ({ user, people: people.filter(p => canSee(user, p, 'viewStats')) })),
  );
  readonly people$ = this.options$.pipe(map(options => options.people));
  groups: { label: string; options: { id: string; name: string }[] }[] = [];
  selected = '';

  ngOnInit(): void {
    this.subscription = combineLatest([this.options$, this.choice]).subscribe(([{ user, people }, id]) => {
      this.groups = ['Deine Charaktere', 'Freigegeben'].map((label, index) => ({
        label,
        options: people.filter(p => (p.owner === user.id) === (index === 0))
          .map(p => ({ id: p.id, name: visibleName(user, p) })),
      })).filter(group => group.options.length);
      const person = people.find(p => p.id === id) ?? people.find(p => p.owner === user.id) ?? people[0];
      this.selected = person?.id ?? '';
      this.hero = person ?? null;
    });
  }

  select(id: string): void {
    localStorage.setItem('sidebar-selected-person', id);
    this.choice.next(id);
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }
}
