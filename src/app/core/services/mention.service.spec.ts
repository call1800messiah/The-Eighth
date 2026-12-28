import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, firstValueFrom, of } from 'rxjs';

import { MentionService, MentionTarget } from './mention.service';
import { CalendarService } from '../calendar/calendar.service';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { RealtimeService } from './supabase-realtime.service';
import { createMockQueryBuilder } from '../../testing/supabase-test-helpers';

const PERSON = '11111111-1111-4111-8111-111111111111';
const HIDDEN = '22222222-2222-4222-8222-222222222222';
const DELETED = '33333333-3333-4333-8333-333333333333';
const QUEST = '44444444-4444-4444-8444-444444444444';
const NOTE = '55555555-5555-4555-8555-555555555555';
const INFO = '66666666-6666-4666-8666-666666666666';

const ENEMY = 'e0000000-0000-4000-8000-000000000001';

describe('MentionService', () => {
  let service: MentionService;
  let api: any;
  let realtime: any;
  let user$: BehaviorSubject<any>;
  let tables: Record<string, any[]>;

  beforeEach(() => {
    tables = {
      people: [{ id: PERSON, name: 'Alrik' }],
      places: [{ id: 'p1', name: 'Gareth' }],
      quests: [{ id: QUEST, name: 'Der Schatz' }],
      notes: [{ id: NOTE, title: null, content: '**Notiz** über Alrik', category: 'Plot' }],
      // GM-only: a player's watch returns no rows.
      enemies: [{ id: ENEMY, name: 'Mholure' }],
      mentions: [],
    };

    realtime = {
      watch: jasmine.createSpy('watch').and.callFake((table: string) => of(tables[table])),
    };

    api = {
      rpc: jasmine.createSpy('rpc').and.returnValue(Promise.resolve({
        data: [{ entity_type: 'person', entity_id: HIDDEN }],
        error: null,
      })),
      from: jasmine.createSpy('from').and.callFake((table: string) => createMockQueryBuilder({
        data: table === 'info_boxes' ? [{ id: INFO, entity_type: 'person', entity_id: PERSON }] : [],
      })),
    };

    user$ = new BehaviorSubject<any>({ id: 'gm', isGM: true });
    TestBed.configureTestingModule({
      providers: [
        MentionService,
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: { user$: user$ } },
        { provide: RealtimeService, useValue: realtime },
        { provide: CalendarService, useValue: { format: (date: any) => date ? `${date.day} BF` : '' } },
      ],
    });
    service = TestBed.inject(MentionService);
  });

  it('lists every mentionable entity with a display name, sorted', async () => {
    const targets = await firstValueFrom(service.getTargets());
    expect(targets.map(t => [t.entityType, t.name])).toEqual([
      ['person', 'Alrik'],
      ['quest', 'Der Schatz'],
      ['place', 'Gareth'],
      ['enemy', 'Mholure'],
      ['note', 'Notiz über Alrik'],
    ]);
  });

  it('fetches only the name columns', () => {
    service.getTargets().subscribe();
    const select = jasmine.createSpy('select');
    const queryFn = realtime.watch.calls.all().find((call: any) => call.args[0] === 'people').args[1];
    queryFn({ select });
    expect(select).toHaveBeenCalledWith('id, name, owner_id');
  });

  it('ranks names starting with the query first', () => {
    const targets: MentionTarget[] = [
      { entityType: 'note', entityId: '1', name: 'Notiz über Alrik' },
      { entityType: 'person', entityId: '2', name: 'Alrik' },
      { entityType: 'place', entityId: '3', name: 'Gareth' },
    ];
    expect(service.search(targets, 'alr').map(t => t.entityId)).toEqual(['2', '1']);
    expect(service.search(targets, '', 2).length).toBe(2);
  });

  it('searches note content too', () => {
    const targets: MentionTarget[] = [
      { entityType: 'note', entityId: '1', name: 'Plotnotiz', searchText: 'Drache im Keller' },
    ];
    expect(service.search(targets, 'drache').length).toBe(1);
  });

  it('resolves visible, hidden and deleted mentions', async () => {
    const resolve = await firstValueFrom(service.resolve([
      { entityType: 'person', entityId: PERSON },
      { entityType: 'person', entityId: HIDDEN },
      { entityType: 'person', entityId: DELETED },
    ]));
    expect(resolve('person', PERSON)).toEqual({ state: 'visible', name: 'Alrik' });
    expect(resolve('person', HIDDEN)).toEqual({ state: 'hidden' });
    expect(resolve('person', DELETED)).toEqual({ state: 'deleted' });
    expect(api.rpc).toHaveBeenCalledWith('mention_targets_exist', {
      p_refs: [
        { entity_type: 'person', entity_id: HIDDEN },
        { entity_type: 'person', entity_id: DELETED },
      ],
    });
  });

  it('does not ask the database when every mention is visible', async () => {
    await firstValueFrom(service.resolve([{ entityType: 'person', entityId: PERSON }]));
    expect(api.rpc).not.toHaveBeenCalled();
  });

  it('treats mentions as hidden, not deleted, when the check fails', async () => {
    api.rpc.and.returnValue(Promise.resolve({ data: null, error: { message: 'boom' } }));
    spyOn(console, 'error');
    const resolve = await firstValueFrom(service.resolve([{ entityType: 'person', entityId: DELETED }]));
    expect(resolve('person', DELETED)).toEqual({ state: 'hidden' });
  });

  it('describes backlinks once per source text', async () => {
    tables['mentions'] = [
      { source_type: 'quest', source_id: QUEST },
      { source_type: 'quest', source_id: QUEST },
      { source_type: 'info_box', source_id: INFO },
      { source_type: 'note', source_id: NOTE },
    ];
    const backlinks = await firstValueFrom(service.getBacklinks('place', 'p1'));
    expect(backlinks.map(b => [b.kind, b.label, b.route])).toEqual([
      ['Info', 'Alrik', { path: `/people/${PERSON}` }],
      ['Notiz', 'Notiz über Alrik', { path: '/notes', queryParams: { note: NOTE } }],
      ['Quest', 'Der Schatz', { path: `/quests/${QUEST}` }],
    ]);
  });

  it('shows only the names of people the viewer may see in backlinks', async () => {
    tables['people'] = [{ id: PERSON, name: 'Alrik von Gareth', owner_id: 'owner' }];
    tables['mentions'] = [{ source_type: 'person', source_id: PERSON }, { source_type: 'info_box', source_id: INFO }];
    const labels = async (user: any) => {
      user$.next(user);
      return (await firstValueFrom(service.getBacklinks('place', 'p1'))).flatMap(b => [b.label, b.target!.name]);
    };
    expect(await labels({ id: 'player' })).toEqual(Array(4).fill('Alrik'));
    for (const user of [{ id: 'player', viewName: true }, { id: 'owner' }, { id: 'gm', isGM: true }]) {
      expect(await labels(user)).toEqual(Array(4).fill('Alrik von Gareth'));
    }
  });

  describe('event backlinks', () => {
    const EVENT = '77777777-7777-4777-8777-777777777777';

    async function eventLabel(row: any) {
      tables['mentions'] = [{ source_type: 'historic_event', source_id: EVENT }];
      api.from.and.callFake((table: string) => createMockQueryBuilder({
        data: table === 'historic_events' ? [{ id: EVENT, content: 'Schlacht', ...row }] : [],
      }));
      const backlinks = await firstValueFrom(service.getBacklinks('place', 'p1'));
      return backlinks[0].label;
    }

    it('asks for the date columns', async () => {
      await eventLabel({});
      expect(api.from).toHaveBeenCalledWith('historic_events');
      const builder = api.from.calls.all().map((c: any) => c.returnValue).find((b: any) => b.select.calls.count() > 0 && b.select.calls.mostRecent().args[0].includes('content'));
      expect(builder.select).toHaveBeenCalledWith('id, content, date_day, date_precision, date_legacy');
    });

    it('labels an event with its formatted date', async () => {
      expect(await eventLabel({ date_day: 100, date_precision: 'year', date_legacy: null })).toBe('100 BF: Schlacht');
    });

    it('falls back to the legacy text', async () => {
      expect(await eventLabel({ date_day: null, date_precision: null, date_legacy: '1. Praios' })).toBe('1. Praios: Schlacht');
    });

    it('has no date prefix without any date', async () => {
      expect(await eventLabel({ date_day: null, date_precision: null, date_legacy: null })).toBe('Schlacht');
    });
  });

  it('watches backlinks of one entity only', () => {
    service.getBacklinks('place', 'p1').subscribe();
    const call = realtime.watch.calls.all().find((c: any) => c.args[0] === 'mentions');
    const query = { select: jasmine.createSpy('select'), eq: jasmine.createSpy('eq') };
    query.select.and.returnValue(query);
    query.eq.and.returnValue(query);
    call.args[1](query);
    expect(query.eq).toHaveBeenCalledWith('entity_type', 'place');
    expect(query.eq).toHaveBeenCalledWith('entity_id', 'p1');
  });

  it('does not watch enemies for players, and starts when the GM role arrives', async () => {
    user$.next({ id: 'p1' });
    const targets$ = service.getTargets();
    expect((await firstValueFrom(targets$)).some(t => t.entityType === 'enemy')).toBeFalse();
    expect(realtime.watch.calls.allArgs().some((args: any[]) => args[0] === 'enemies')).toBeFalse();
    user$.next({ id: 'p1', isGM: true });
    expect((await firstValueFrom(targets$)).some(t => t.entityType === 'enemy')).toBeTrue();
  });

  it('lists an enemy whose stat block mentions the entity as a backlink', async () => {
    tables['mentions'] = [{ source_type: 'enemy', source_id: ENEMY }];
    const [backlink] = await firstValueFrom(service.getBacklinks('person', PERSON));
    expect(backlink).toEqual(jasmine.objectContaining({ kind: 'Gegner', label: 'Mholure', route: { path: `/enemies/${ENEMY}` } }));
  });
});
