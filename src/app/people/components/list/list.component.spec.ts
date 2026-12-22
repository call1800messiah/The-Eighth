import { firstValueFrom, of } from 'rxjs';
import type { Person } from '../../models/person';
import { PeopleService } from '../../services/people.service';
import { LiveSessionService } from '../../../core/services/live-session.service';
import { FlowService } from '../../../flow/services/flow.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { ListComponent } from './list.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('ListComponent', () => {
  let component: ListComponent;
  let fixture: ComponentFixture<ListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ListComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: LiveSessionService, useValue: { live: () => null } },
        { provide: FlowService, useValue: {} },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(ListComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('offers the three most frequent tags in descending order', async () => {
    const people = [
      { tags: ['Adel', 'Handel', 'Magie', 'Nequaner'] },
      { tags: ['Handel', 'Magie', 'Nequaner'] },
      { tags: ['Magie', 'Nequaner'] },
      { tags: ['Nequaner'] },
    ] as Person[];
    spyOn(TestBed.inject(PeopleService), 'getPeople').and.returnValue(of(people));
    const list = TestBed.createComponent(ListComponent).componentInstance;
    expect(await firstValueFrom(list.tags$)).toEqual(['Nequaner', 'Magie', 'Handel']);
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});

describe('ListComponent dead filter', () => {
  let component: ListComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ListComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: LiveSessionService, useValue: { live: () => null } },
        { provide: FlowService, useValue: {} },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    component = TestBed.createComponent(ListComponent).componentInstance;
  });

  const living = { id: 'a', name: 'Alrik', death: null, deathLegacy: null };
  const legacyDead = { id: 'b', name: 'Bosper', death: null, deathLegacy: 'Bald' };
  const dead = { id: 'c', name: 'Cora', death: { day: 3, precision: 'day' }, deathLegacy: null };

  it('hides people with only a legacy death text unless show-dead', () => {
    const filter = (component as any).filterPeopleByText.bind(component);
    expect(filter([[living, legacyDead, dead], '', false]).map((p: any) => p.id)).toEqual(['a']);
    expect(filter([[living, legacyDead, dead], '', true]).length).toBe(3);
  });
});

describe('ListComponent text filter', () => {
  let filter: (data: [any[], string, boolean]) => any[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [ListComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: LiveSessionService, useValue: { live: () => null } },
        { provide: FlowService, useValue: {} },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    const component = TestBed.createComponent(ListComponent).componentInstance;
    filter = (component as any).filterPeopleByText.bind(component);
  });

  const alrik = { id: 'a', name: 'Alrik', title: 'Ritter', race: 'Mensch', culture: 'Mittelreich', tags: ['Adel'] };
  const bosper = { id: 'b', name: 'Bosper', title: null, race: 'Zwerg', culture: null, tags: ['Händler'] };
  const cora = { id: 'c', name: 'Cora', title: 'Baronin', race: 'Elf', culture: null, tags: ['Adel', 'Spionin'] };
  const ids = (text: string) => filter([[alrik, bosper, cora], text, true]).map((p) => p.id);

  it('still finds a single word in any field', () => {
    expect(ids('ritter')).toEqual(['a']);
    expect(ids('händ')).toEqual(['b']);
  });

  it('needs every word, each in any field', () => {
    expect(ids('adel elf')).toEqual(['c']);
  });

  it('offers alternatives with |', () => {
    expect(ids('zwerg | elf')).toEqual(['b', 'c']);
  });

  it('excludes people with a negated word', () => {
    expect(ids('adel -spionin')).toEqual(['a']);
  });
});
