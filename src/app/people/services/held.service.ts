import { Injectable, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import { AuthService } from '../../core/services/auth.service';
import type { Person } from '../models';
import { canSee } from '../person-access';
import { RulesService } from '../../rules/services/rules.service';
import { PeopleService } from './people.service';

const CHOICE = 'sidebar-selected-person';

/** The character picked in the Held panel, for the panel itself and for rolls made elsewhere. */
@Injectable({ providedIn: 'root' })
export class HeldService {
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  private readonly peopleService = inject(PeopleService);
  private readonly rules = inject(RulesService);
  private readonly people = toSignal(this.peopleService.getPeople(), { initialValue: [] as Person[] });
  private readonly choice = signal(localStorage.getItem(CHOICE));

  /**
   * The user's role, the people and their rules have arrived. Before, nobody
   * picked or a missing skill says nothing, and `pick()` could replace a stored choice.
   */
  readonly loaded = computed(() => this.user()?.isGM !== undefined && this.peopleService.loaded() && this.rules.loaded());
  /** Whose values the user may see. */
  readonly options = computed(() => this.people().filter(person => canSee(this.user(), person, 'viewStats')));
  /** Picked by the user on this device, and still visible to them; null before that. */
  readonly picked = computed(() => this.options().find(person => person.id === this.choice()) ?? null);
  /** Whom the panel shows: the pick, else an own character, else the first. */
  readonly shown = computed(() => this.picked()
    ?? this.options().find(person => person.owner === this.user()?.id)
    ?? this.options()[0]
    ?? null);

  pick(id: string): void {
    localStorage.setItem(CHOICE, id);
    this.choice.set(id);
  }
}
