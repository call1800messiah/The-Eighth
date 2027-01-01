import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { MentionService } from '../../../core/services/mention.service';
import { FlowService } from '../../../flow/services/flow.service';
import { NotesService } from '../../../notes/services/notes.service';
import { PeopleService } from '../../../people/services/people.service';
import { PersonPinsService } from '../../../people/services/person-pins.service';
import { QuestsService } from '../../../quests/services/quests.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { CampaignService } from '../../services/campaign.service';
import { OverviewComponent } from './overview.component';

describe('OverviewComponent', () => {
  let fixture: ComponentFixture<OverviewComponent>;
  let user$: BehaviorSubject<any>;
  let pins$: BehaviorSubject<string[]>;
  let toggle: jasmine.Spy;
  let flows$: BehaviorSubject<any[]>;
  const el = () => fixture.nativeElement as HTMLElement;
  const headings = () => Array.from(el().querySelectorAll('h2')).map(h => h.firstChild!.textContent!.trim());

  const quest = (id: string, values = {}) => ({ id, name: id, type: 'main', description: '', completed: false, status: 'published', ...values });
  const quests = [
    quest('Offen'), quest('Teil', { parent: { id: 'Offen' } }), quest('Teil fertig', { parent: { id: 'Offen' }, completed: true }),
    quest('Fertig', { completed: true }), quest('Entwurf', { status: 'draft' }),
  ];
  const note = (id: string, owner: string, created: string) => ({ id, owner, title: id, content: '', category: 'Brief ', created: new Date(created) });

  beforeEach(() => {
    user$ = new BehaviorSubject<any>({ id: 'p1', isGM: false });
    pins$ = new BehaviorSubject(['npc', 'verborgen']);
    toggle = jasmine.createSpy('toggle').and.resolveTo(true);
    flows$ = new BehaviorSubject<any[]>([{ id: 'f', date: new Date(2020, 0, 1), title: 'Damals', items: [{ id: 'i', order: 0, type: 'quest', questId: 'Offen' }] }]);
    TestBed.configureTestingModule({
      declarations: [OverviewComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: AuthService, useValue: { user$ } },
        { provide: CampaignService, useValue: { getCampaignInfo: () => of({ id: 'c', date: { day: 1, precision: 'day' }, ship: 'Isidas Hoffnung', crewcount: 89, xp: 1200, timelineId: 't' }) } },
        { provide: PeopleService, useValue: { getPeople: () => of([{ id: 'npc', name: 'Meral', owner: 'gm' }, { id: 'pc', name: 'Katun', owner: 'p1', pc: true }]) } },
        { provide: FlowService, useValue: { getFlows: () => flows$ } },
        { provide: MentionService, useValue: { getTargets: () => of([{ entityType: 'quest', entityId: 'Offen', name: 'Offen' }]) } },
        { provide: PersonPinsService, useValue: { watch: () => pins$, toggle } },
        { provide: QuestsService, useValue: { getQuests: () => of(quests) } },
        { provide: NotesService, useValue: {
          getNotes: () => of([note('alt', 'p1', '2026-01-01'), note('neu', 'p1', '2026-02-01'), note('fremd', 'p2', '2026-03-01')]),
          getNotesWithImages: () => of(new Set()), loaded: () => true,
        } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(OverviewComponent);
    fixture.detectChanges();
  });

  it('gives a player their characters, quests, pins and notes, but no AP and no pencil', () => {
    expect(headings()).toEqual(['Deine Charaktere', 'Sessions', 'Offene Abenteuer', 'Angepinnt', 'Deine Notizen']);
    expect(el().querySelector('.facts')!.textContent).toContain('Isidas Hoffnung');
    expect(el().querySelector('.facts')!.textContent).not.toContain('AP');
    expect(el().querySelector('.facts button')).toBeNull();
    expect((el().querySelector('app-timeline') as any).timelineId).toBe('t');
  });

  it('gives a GM AP and the pencil, and no notes', () => {
    user$.next({ id: 'gm', isGM: true });
    fixture.detectChanges();
    expect(headings()).not.toContain('Deine Notizen');
    expect(el().querySelector('.facts')!.textContent).toContain('AP');
    el().querySelector<HTMLButtonElement>('.facts button')!.click();
    fixture.detectChanges();
    expect(el().querySelector('app-edit-campaign')).not.toBeNull();
  });

  it('shows neither notes nor GM tools before the role is known', () => {
    user$.next({ id: 'gm' });
    fixture.detectChanges();
    expect(el().querySelector('app-quick-note, .facts button')).toBeNull();
  });

  it('shows only open quests, without counts or drafts, types at the end, access for a GM only', () => {
    for (const isGM of [false, true]) {
      user$.next({ id: 'x', isGM });
      fixture.detectChanges();
      const tree = el().querySelector('ui-tree') as any;
      expect(tree.expanded).toBeTrue();
      expect(tree.typeEnd).toBeTrue();
      expect(tree.checks).toBeFalsy();
      expect(tree.nodes.map((node: any) => [node.name, node.children.map((child: any) => child.name)])).toEqual([['Offen', ['Teil']]]);
      expect(tree.nodes[0].progress ?? tree.nodes[0].meta).toBeUndefined();
      expect(tree.nodes[0].access?.id).toBe(isGM ? 'Offen' : undefined);
    }
  });

  it('shows pinned people the viewer can see, and unpins them', () => {
    const cards = el().querySelectorAll('app-pin-card');
    expect(Array.from(cards).map((card: any) => card.person.name)).toEqual(['Meral']);
    cards[0].dispatchEvent(new Event('unpin'));
    expect(toggle).toHaveBeenCalledOnceWith('npc', false);
    pins$.next([]);
    fixture.detectChanges();
    expect(headings()).not.toContain('Angepinnt');
  });

  it('lists the viewer\'s own notes, newest first', () => {
    expect(Array.from(el().querySelectorAll('app-note-card')).map((card: any) => card.note.id)).toEqual(['neu', 'alt']);
    expect((el().querySelector('app-quick-note') as any).categories).toEqual(['Brief']);
  });

  const board = () => el().querySelector<HTMLElement>('.board')!;
  const areas = () => board().style.getPropertyValue('--board-areas');
  const blocks = () => Array.from(board().children).map(child => child.className.split(' ')[0]);

  it('gives a player half columns: characters beside sessions, quests beside pins and notes', () => {
    expect(blocks()).toEqual(['characters-block', 'sessions', 'quests', 'side']);
    expect(areas()).toBe('"characters sessions" "quests side"');
    expect(board().style.getPropertyValue('--board-columns')).toBe('minmax(0, 1fr) minmax(0, 1fr)');
    expect(el().querySelector('.side .notes')).not.toBeNull();
    expect((el().querySelector('ui-tree') as any).columns).toBe(1);
  });

  it('gives a GM the sessions beside the open quests, neither in two columns', () => {
    user$.next({ id: 'gm', isGM: true });
    pins$.next([]);
    fixture.detectChanges();
    const sessions = el().querySelector('.board > .sessions app-overview-sessions') as any;
    expect(sessions.sessions.map((session: any) => [session.kind, session.flow.id, session.groups[0].items[0].name])).toEqual([['last', 'f', 'Offen']]);
    expect(areas()).toContain('"sessions quests"');
    expect(el().querySelector('.side')).toBeNull();
    expect((el().querySelector('ui-tree') as any).columns).toBe(1);
  });

  it('gives a GM the open quests the whole width, in one column, when there is nothing beside them', () => {
    user$.next({ id: 'gm', isGM: true });
    pins$.next([]);
    flows$.next([]);
    fixture.detectChanges();
    expect(el().querySelector('.sessions')).toBeNull();
    expect(areas()).toContain('"quests quests"');
    expect((el().querySelector('ui-tree') as any).columns).toBe(1);
  });

  it('keeps one column until the role is known', () => {
    user$.next({ id: 'gm' });
    fixture.detectChanges();
    expect(areas()).not.toBe('');
    expect(areas()).not.toMatch(/"\w+ \w+"/);
    expect(board().style.getPropertyValue('--board-columns')).toBe('minmax(0, 1fr)');
  });
});
