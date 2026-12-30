import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { NotesService } from '../../services/notes.service';
import { ListNotesComponent } from './list-notes.component';

describe('ListNotesComponent', () => {
  const rumour = { id: 'a', title: 'Gerücht', category: 'Gardetal', content: 'Die Brücke ist eingestürzt', owner: 'user-1' };
  const letter = { id: 'b', title: 'Brief', category: 'Gardetal ', content: 'Von der Baronin', owner: 'other' };
  const loose = { id: 'c', title: 'Lose', category: null, content: 'x', owner: 'other' };
  const quote = { id: 'd', title: '', category: 'Zitat', content: 'Hm', owner: 'other' };
  let notes$: BehaviorSubject<any[]>;

  function create(note?: string): any {
    notes$ = new BehaviorSubject<any[]>([rumour, letter, loose, quote]);
    TestBed.configureTestingModule({
      declarations: [ListNotesComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: NotesService, useValue: { getNotes: () => notes$, getNotesWithImages: () => of(new Set(['a'])), loaded: () => true } },
        { provide: ActivatedRoute, useValue: { queryParamMap: of(convertToParamMap(note ? { note } : {})) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const fixture = TestBed.createComponent(ListNotesComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }
  const ids = (list: any) => list.sections().flatMap((section: any) => section.items.map((note: any) => note.id));

  beforeEach(() => localStorage.removeItem('notes-filter'));
  afterEach(() => localStorage.removeItem('notes-filter'));

  it('offers the categories by size, those without one last', () => {
    expect(create().chips().map((chip: any) => [chip.label, chip.count])).toEqual([['Gardetal', 2], ['Zitat', 1], ['Ohne Kategorie', 1]]);
  });

  it('filters by category and by title, category and content', () => {
    const list = create();
    list.category.set('Gardetal');
    expect(ids(list)).toEqual(['a', 'b']);
    list.setFilter('gardetal -baronin');
    expect(ids(list)).toEqual(['a']);
    list.category.set('Ohne Kategorie');
    list.setFilter('');
    expect(ids(list)).toEqual(['c']);
  });

  it('goes back to all notes when the chosen category is gone', () => {
    const list = create();
    list.category.set('Zitat');
    notes$.next([rumour]);
    expect(ids(list)).toEqual(['a']);
  });

  it('keeps an open edit through filters, changes and deletion elsewhere', () => {
    const list = create();
    list.edited.start(rumour);
    list.setFilter('baronin');
    notes$.next([{ ...rumour, content: 'anders' }, letter]);
    expect(list.sections()[0].items).toEqual([rumour, letter]);
    notes$.next([letter]);
    expect(ids(list)).toEqual(['b', 'a']);
  });

  it('lets only the owner or a GM edit', () => {
    const list = create();
    expect([list.canEdit(rumour), list.canEdit(letter)]).toEqual([true, false]);
  });

  it('marks a linked note and clears the filter for this visit only', () => {
    localStorage.setItem('notes-filter', 'etwas');
    const list = create('a');
    expect(list.linked()).toBe('a');
    expect(list.filter()).toBe('');
    expect(localStorage.getItem('notes-filter')).toBe('etwas');
  });
});
