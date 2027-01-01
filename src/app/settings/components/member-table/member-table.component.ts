import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import type { User } from '../../../core/models/user';
import { UserService } from '../../../core/services/user.service';
import type { Person } from '../../../people/models/person';
import { PeopleService } from '../../../people/services/people.service';

type Flag = 'viewName' | 'viewTitle' | 'viewBanner' | 'viewLocation' | 'viewAncestry' | 'viewStats';

/** GMs first, then the players, agents last. */
const rank = (user: User) => user.isGM ? 0 : user.isAssistant ? 2 : 1;

/**
 * Everyone in the campaign and what they see of people they don't own (GM).
 * Only to look at: creating members and changing the flags comes with
 * multi-campaign support. docs/design/components/MemberTable.
 */
@Component({
  selector: 'app-member-table',
  templateUrl: './member-table.component.html',
  styleUrl: './member-table.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class MemberTableComponent {
  private readonly users = toSignal(inject(UserService).getUsers(), { initialValue: [] as User[] });
  private readonly people = toSignal(inject(PeopleService).getPeople(), { initialValue: [] as Person[] });

  protected readonly flags: { key: Flag; label: string }[] = [
    { key: 'viewName', label: 'Volle Namen' },
    { key: 'viewTitle', label: 'Titel' },
    { key: 'viewBanner', label: 'Banner' },
    { key: 'viewLocation', label: 'Aufenthaltsort' },
    { key: 'viewAncestry', label: 'Abstammung' },
    { key: 'viewStats', label: 'Werte' },
  ];
  protected readonly members = computed(() => [...this.users()]
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'de'))
    .map(user => ({
      user,
      role: user.isGM ? 'Spielleitung' : user.isAssistant ? 'Assistent' : 'Spieler',
      /** Instead of the flags, which don't apply to them. */
      sees: user.isGM ? 'sieht alles' : user.isAssistant ? 'liest alles, schreibt nur Entwürfe' : null,
      characters: this.people().filter(person => person.pc && person.owner === user.id),
    })));
}
