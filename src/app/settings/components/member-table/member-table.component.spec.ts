import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { UserService } from '../../../core/services/user.service';
import { PeopleService } from '../../../people/services/people.service';
import { MemberTableComponent } from './member-table.component';

describe('MemberTableComponent', () => {
  it('lists GMs, players and Claude, with flags for players only', () => {
    TestBed.configureTestingModule({
      declarations: [MemberTableComponent],
      providers: [
        { provide: UserService, useValue: { getUsers: () => of([
          { id: 'c', name: 'Claude', isAssistant: true }, { id: 'p', name: 'Renon', isGM: false, viewName: true }, { id: 'g', name: 'Zorn', isGM: true },
        ]) } },
        { provide: PeopleService, useValue: { getPeople: () => of([
          { id: '1', name: 'Thalio', pc: true, owner: 'p' }, { id: '2', name: 'Wirt', pc: false, owner: 'p' },
        ]) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const fixture = TestBed.createComponent(MemberTableComponent);
    fixture.detectChanges();
    const rows: HTMLElement[] = Array.from(fixture.nativeElement.querySelectorAll('tbody tr'));
    expect(rows.map(row => row.querySelector('th')!.textContent)).toEqual(['Zorn', 'Renon', 'Claude']);
    expect(rows.map(row => row.querySelector('.sees')?.textContent)).toEqual(['sieht alles', undefined, 'liest alles, schreibt nur Entwürfe']);
    expect(rows[1].querySelectorAll('ui-avatar').length).toBe(1);
    expect(rows[1].querySelectorAll('.flag').length).toBe(6);
    expect(rows[1].querySelectorAll('[aria-label="sichtbar"]').length).toBe(1);
  });
});
