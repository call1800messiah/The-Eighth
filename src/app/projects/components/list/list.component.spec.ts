import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { ProjectService } from '../../services/project.service';
import { ListComponent } from './list.component';

describe('Projects ListComponent', () => {
  const requirement = (skill: string, currentPoints: number) => ({ id: skill, skill, threshold: 0, currentPoints, requiredPoints: 10 });
  const forge = {
    id: 'a', name: 'Schmiede', interval: 'Woche', benefit: 'Waffen', owner: 'user-1',
    requirements: [requirement('Metallbearbeitung', 2)], milestones: [{ id: 'm', description: 'Esse gebaut', requiredPoints: 5 }],
  };
  const library = {
    id: 'b', name: 'Bibliothek', interval: 'Monat', benefit: 'Wissen', owner: 'other',
    requirements: [requirement('Rechnen', 10)], milestones: [{ id: 'n', description: 'Regale gebaut', requiredPoints: 5 }],
  };
  let list: any;
  const groups = () => list.groups().map((group: any) => [group.label, group.items.map((project: any) => project.id)]);

  beforeEach(() => {
    localStorage.removeItem('projects-filter');
    TestBed.configureTestingModule({
      declarations: [ListComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: ProjectService, useValue: { getProjects: () => of([forge, library]), loaded: () => true } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const fixture = TestBed.createComponent(ListComponent);
    fixture.detectChanges();
    list = fixture.componentInstance;
  });
  afterEach(() => localStorage.removeItem('projects-filter'));

  it('adds the finished projects below the open ones on demand', () => {
    expect(groups()).toEqual([['', ['a']]]);
    list.showCompleted.set(true);
    expect(groups()).toEqual([['', ['a']], ['Abgeschlossen', ['b']]]);
  });

  it('filters by name, interval, goal, skills and milestones', () => {
    list.showCompleted.set(true);
    list.setFilter('metall esse');
    expect(groups()).toEqual([['', ['a']]]);
    list.setFilter('gebaut -woche');
    expect(groups()).toEqual([['Abgeschlossen', ['b']]]);
  });

  it('says when only finished projects are left', () => {
    list.setFilter('bibliothek');
    expect(groups()).toEqual([]);
    expect(list.emptyText()).toContain('abgeschlossene');
  });

  it('keeps a finished project while it is edited', () => {
    list.edited.start(library);
    expect(groups()).toEqual([['', ['a']], ['Abgeschlossen', ['b']]]);
  });
});
