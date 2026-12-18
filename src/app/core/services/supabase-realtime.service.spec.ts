import { TestBed } from '@angular/core/testing';

import { RealtimeService } from './supabase-realtime.service';
import { SUPABASE_CLIENT } from '../providers/supabase.provider';
import { createMockQueryBuilder } from '../../testing/supabase-test-helpers';

describe('RealtimeService', () => {
  let service: RealtimeService;
  let mockSupabase: any;
  let mockQueryBuilder: any;
  let mockChannel: any;

  beforeEach(() => {
    mockQueryBuilder = createMockQueryBuilder({ data: [{ id: '1', name: 'Test' }] });

    mockChannel = {
      on: jasmine.createSpy('on').and.callFake(function(this: any) { return this; }),
      subscribe: jasmine.createSpy('subscribe').and.callFake(function(this: any) { return this; }),
    };

    mockSupabase = {
      from: jasmine.createSpy('from').and.returnValue(mockQueryBuilder),
      channel: jasmine.createSpy('channel').and.returnValue(mockChannel),
      removeChannel: jasmine.createSpy('removeChannel'),
      // ensureDocumentAccessChannel() calls auth.getSession() to scope the
      // document_access subscription to the current user. A session with a
      // user id lets that path run; without `auth` at all, every test in this
      // suite dies on `getSession of undefined`.
      auth: {
        getSession: jasmine.createSpy('getSession').and.returnValue(
          Promise.resolve({ data: { session: { user: { id: 'user-1' } } }, error: null })
        ),
      },
    };

    TestBed.configureTestingModule({
      providers: [
        RealtimeService,
        { provide: SUPABASE_CLIENT, useValue: mockSupabase },
      ],
    });
    service = TestBed.inject(RealtimeService);
  });

  afterEach(() => {
    service.ngOnDestroy();
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('watch()', () => {
    it('should fetch initial data from the table', (done) => {
      service.watch<any>('people' as any).subscribe(data => {
        expect(data).toEqual([{ id: '1', name: 'Test' }]);
        expect(mockSupabase.from).toHaveBeenCalledWith('people');
        done();
      });
    });

    it('should subscribe to realtime changes', (done) => {
      service.watch<any>('notes' as any, undefined, 'notes').subscribe(() => {
        expect(mockSupabase.channel).toHaveBeenCalled();
        expect(mockChannel.on).toHaveBeenCalledWith(
          'postgres_changes',
          jasmine.objectContaining({ event: '*', schema: 'public', table: 'notes' }),
          jasmine.any(Function),
        );
        done();
      });
    });

    it('subscribes to no change events of a view itself, only to its trigger tables', (done) => {
      service.watch<any>('entity_display_images' as any, undefined, 'view', ['image_links' as any]).subscribe(() => {
        const tables = mockChannel.on.calls.allArgs()
          .filter((args: any[]) => args[0] === 'postgres_changes')
          .map((args: any[]) => args[1].table);
        expect(tables).toContain('image_links');
        expect(tables).not.toContain('entity_display_images');
        done();
      });
    });

    it('a trigger table with `when` refetches only for the changes it accepts', async () => {
      const handlers = new Map<string, (payload: any) => void>();
      mockChannel.on.and.callFake(function(this: any, type: string, opts: any, handler: any) {
        if (type === 'postgres_changes') handlers.set(opts.table, handler);
        return this;
      });
      const sub = service.watch<any>('people' as any, undefined, 'when', [
        { table: 'image_links' as any, when: (change) => change.new?.entity_type === 'person' },
      ]).subscribe();
      await Promise.resolve();
      mockSupabase.from.calls.reset();

      handlers.get('image_links')!({ eventType: 'INSERT', new: { entity_type: 'place' }, old: {} });
      expect(mockSupabase.from).not.toHaveBeenCalled();
      handlers.get('image_links')!({ eventType: 'INSERT', new: { entity_type: 'person' }, old: {} });
      expect(mockSupabase.from).toHaveBeenCalledTimes(1);
      sub.unsubscribe();
    });

    it('an access change this client broadcasts re-runs its own watches too', async () => {
      // Broadcast is not delivered to its sender, so the GM who changed
      // access would otherwise keep the old result.
      mockChannel.send = jasmine.createSpy('send');
      const sub = service.watch<any>('images' as any, undefined, 'own-broadcast').subscribe();
      await Promise.resolve();
      mockSupabase.from.calls.reset();

      service.broadcastAccessChange('image');

      expect(mockChannel.send).toHaveBeenCalled();
      expect(mockSupabase.from).toHaveBeenCalledTimes(1);
      sub.unsubscribe();
    });

    it('should return cached observable for same cache key', () => {
      const obs1 = service.watch<any>('people' as any, undefined, 'people-cache');
      const obs2 = service.watch<any>('people' as any, undefined, 'people-cache');
      expect(obs1).toBe(obs2);
    });

    it('should apply queryFn to the select query', (done) => {
      const queryFn = jasmine.createSpy('queryFn').and.returnValue(mockQueryBuilder);

      service.watch<any>('people' as any, queryFn).subscribe(() => {
        expect(queryFn).toHaveBeenCalled();
        done();
      });
    });

    it('should clean up channel on unsubscribe', (done) => {
      const sub = service.watch<any>('people' as any).subscribe(() => {
        sub.unsubscribe();
        expect(mockSupabase.removeChannel).toHaveBeenCalledWith(mockChannel);
        done();
      });
    });

    it('should emit empty array when data is null', (done) => {
      const nullBuilder = createMockQueryBuilder({ data: null });
      mockSupabase.from.and.returnValue(nullBuilder);

      service.watch<any>('people' as any, undefined, 'null-test').subscribe(data => {
        expect(data).toEqual([]);
        done();
      });
    });
  });

  describe('watchOne()', () => {
    it('should fetch a single row by id', (done) => {
      const singleBuilder = createMockQueryBuilder({ data: { id: 'abc', name: 'Single' } });
      mockSupabase.from.and.returnValue(singleBuilder);

      service.watchOne<any>('people' as any, 'abc').subscribe(data => {
        expect(data).toEqual({ id: 'abc', name: 'Single' });
        expect(singleBuilder.eq).toHaveBeenCalledWith('id', 'abc');
        expect(singleBuilder.single).toHaveBeenCalled();
        done();
      });
    });

    it('should use custom select query when provided', (done) => {
      const singleBuilder = createMockQueryBuilder({ data: { id: 'x' } });
      mockSupabase.from.and.returnValue(singleBuilder);

      service.watchOne<any>('people' as any, 'x', '*, user_roles(role)').subscribe(() => {
        expect(singleBuilder.select).toHaveBeenCalledWith('*, user_roles(role)');
        done();
      });
    });

    it('should subscribe to realtime changes filtered by id', (done) => {
      const singleBuilder = createMockQueryBuilder({ data: { id: 'y' } });
      mockSupabase.from.and.returnValue(singleBuilder);

      service.watchOne<any>('notes' as any, 'y').subscribe(() => {
        expect(mockChannel.on).toHaveBeenCalledWith(
          'postgres_changes',
          jasmine.objectContaining({ filter: 'id=eq.y' }),
          jasmine.any(Function),
        );
        done();
      });
    });
  });

  describe('watchOne() sharing', () => {
    it('two watchers of one row share a channel, which stays open until the last one leaves', () => {
      // realtime-js returns the joined channel for the same topic, and adding a
      // postgres_changes listener to it throws; so a second watcher must share.
      mockSupabase.from.and.returnValue(createMockQueryBuilder({ data: { id: 'r1' } }));
      const first = service.watchOne<any>('rolls' as any, 'r1');
      const second = service.watchOne<any>('rolls' as any, 'r1');
      expect(second).toBe(first);

      const a = first.subscribe();
      const b = second.subscribe();
      const rowChannels = mockSupabase.channel.calls.allArgs().filter((args: any[]) => String(args[0]).startsWith('realtime:rolls:r1'));
      expect(rowChannels.length).toBe(1);

      a.unsubscribe();
      expect(mockSupabase.removeChannel).not.toHaveBeenCalled();
      b.unsubscribe();
      expect(mockSupabase.removeChannel).toHaveBeenCalledWith(mockChannel);
    });

    it('a different select of the same row gets its own observable', () => {
      expect(service.watchOne<any>('rolls' as any, 'r1', 'id'))
        .not.toBe(service.watchOne<any>('rolls' as any, 'r1'));
    });
  });

    describe('channel names', () => {
    // realtime-js keeps a leaving channel under its name until the server
    // confirms the leave, and channel(name) hands that one back: a watcher
    // subscribing again in the same tick would get a dead channel.
    const topics = (prefix: string) => mockSupabase.channel.calls.allArgs()
      .map((args: any[]) => String(args[0]))
      .filter((topic: string) => topic.startsWith(prefix));

    it('a watch subscribed again after its last watcher left opens a channel of a new name', () => {
      const watched = service.watch<any>('people' as any, undefined, 'people-again', ['person_tags' as any]);
      watched.subscribe().unsubscribe();
      watched.subscribe();

      const own = topics('realtime:people:');
      const trigger = topics('realtime:person_tags:');
      expect(own.length).toBe(2);
      expect(own[1]).not.toBe(own[0]);
      expect(trigger.length).toBe(2);
      expect(trigger[1]).not.toBe(trigger[0]);
    });

    it('watchOne subscribed again opens a channel of a new name', () => {
      mockSupabase.from.and.returnValue(createMockQueryBuilder({ data: { id: 'r2' } }));
      service.watchOne<any>('rolls' as any, 'r2').subscribe().unsubscribe();
      service.watchOne<any>('rolls' as any, 'r2').subscribe();

      const opened = topics('realtime:rolls:r2');
      expect(opened.length).toBe(2);
      expect(opened[1]).not.toBe(opened[0]);
    });

    it('selects that differ only in punctuation get channels of their own', () => {
      mockSupabase.from.and.returnValue(createMockQueryBuilder({ data: { id: 'p1' } }));
      service.watchOne<any>('people' as any, 'p1', 'id,name').subscribe();
      service.watchOne<any>('people' as any, 'p1', 'id, name').subscribe();

      const opened = topics('realtime:people:p1');
      expect(opened.length).toBe(2);
      expect(opened[1]).not.toBe(opened[0]);
    });

    it('forgets a watchOne nobody watches any more', () => {
      mockSupabase.from.and.returnValue(createMockQueryBuilder({ data: { id: 'r3' } }));
      const first = service.watchOne<any>('rolls' as any, 'r3');
      first.subscribe().unsubscribe();
      expect(service.watchOne<any>('rolls' as any, 'r3')).not.toBe(first);
    });
  });

    describe('ngOnDestroy()', () => {
    it('should remove all channels and clear cache', (done) => {
      service.watch<any>('people' as any, undefined, 'destroy-test').subscribe(() => {
        service.ngOnDestroy();
        expect(mockSupabase.removeChannel).toHaveBeenCalled();
        done();
      });
    });
  });
});
