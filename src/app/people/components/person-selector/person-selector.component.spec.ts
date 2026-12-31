import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { BehaviorSubject, of } from 'rxjs';

import { PersonSelectorComponent } from './person-selector.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { AuthService } from '../../../core/services/auth.service';
import { HeldService } from '../../services/held.service';
import { PeopleService } from '../../services/people.service';
import { RulesService } from '../../../rules/services/rules.service';
import type { Person } from '../../models';

describe('PersonSelectorComponent', () => {
  const people = [
    { id: 'p1', name: 'Alrik', owner: 'user-1' },
    { id: 'p2', name: 'Boronian Sohn', owner: 'user-2' },
    { id: 'p3', name: 'Cyriane', owner: 'gm-1' },
  ] as Person[];

  let component: PersonSelectorComponent;
  let fixture: ComponentFixture<PersonSelectorComponent>;
  let user$: BehaviorSubject<any>;
  let held: HeldService;
  const rulesLoaded = signal(true);

  async function setup(user: { id: string; isGM?: boolean }) {
    localStorage.removeItem('sidebar-selected-person');
    user$ = new BehaviorSubject<any>(user);
    await TestBed.configureTestingModule({
      declarations: [PersonSelectorComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: AuthService, useValue: { user, user$ } },
        { provide: PeopleService, useValue: { getPeople: () => of(people), loaded: signal(true) } },
        { provide: RulesService, useValue: { loaded: rulesLoaded } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(PersonSelectorComponent);
    component = fixture.componentInstance;
    held = TestBed.inject(HeldService);
    fixture.detectChanges();
  }

  it('should create', async () => {
    await setup({ id: 'user-1', isGM: false });
    expect(component).toBeTruthy();
    for (const selector of ['app-stats', 'ui-roll-modifier', 'ui-last-roll']) {
      expect(fixture.nativeElement.querySelector(selector)).not.toBeNull();
    }
  });

  it('lists only their own characters for a player', async () => {
    await setup({ id: 'user-1', isGM: false });
    const listed = held.options();
    expect(listed.map(p => p.id)).toEqual(['p1']);
  });

  it('lists every character for a GM, in the order the service gives', async () => {
    await setup({ id: 'gm-1', isGM: true });
    const listed = held.options();
    expect(listed.map(p => p.id)).toEqual(['p1', 'p2', 'p3']);
  });

  it('lists every character once the GM role arrives after the first emission', async () => {
    // AuthService emits the session user before the users table has loaded,
    // so isGM is missing at first, and the sidebar exists from app start.
    await setup({ id: 'gm-1' });
    user$.next({ id: 'gm-1', isGM: true });
    const listed = held.options();
    expect(listed.map(p => p.id)).toEqual(['p1', 'p2', 'p3']);
  });

  it('counts as loaded only with the role, the people and the rules', async () => {
    await setup({ id: 'user-1' });
    expect(held.loaded()).toBeFalse();
    user$.next({ id: 'user-1', isGM: false });
    expect(held.loaded()).toBeTrue();
    rulesLoaded.set(false);
    expect(held.loaded()).toBeFalse();
    rulesLoaded.set(true);
  });

  it('only keeps shared choices while viewStats is granted, without revealing surnames', async () => {
    await setup({ id: 'user-1' });
    user$.next({ id: 'user-1', viewStats: true });
    expect(component.groups()[1].options.map(p => p.id)).toEqual(['p2', 'p3']);
    expect(component.groups()[1].options[0].name).toBe('Boronian');
    spyOn(Storage.prototype, 'setItem');
    held.pick('p2');
    expect(held.shown().id).toBe('p2');
    user$.next({ id: 'user-1', viewStats: false });
    expect(component.groups().length).toBe(1);
    expect(held.picked()).toBeNull();
    expect(held.shown().id).toBe('p1');
    user$.next(null);
    expect(held.shown()).toBeNull();
  });
});
