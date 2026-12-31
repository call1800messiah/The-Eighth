import { TestBed } from '@angular/core/testing';

import { TimelineService } from './timeline.service';
import { DataService } from '../../core/services/data.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { createMockDataService, createMockRealtimeService } from '../../testing/supabase-test-helpers';

describe('TimelineService', () => {
  let service: TimelineService;
  let mockData: ReturnType<typeof createMockDataService>;
  let mockRealtime: ReturnType<typeof createMockRealtimeService>;

  beforeEach(() => {
    mockData = createMockDataService();
    mockRealtime = createMockRealtimeService();

    TestBed.configureTestingModule({
      providers: [
        TimelineService,
        { provide: DataService, useValue: mockData },
        { provide: RealtimeService, useValue: mockRealtime },
      ],
    });
    service = TestBed.inject(TimelineService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('getEvents()', () => {
    const row = (id: string, values = {}) => ({
      id, content: '', date_day: null, date_precision: null, date_legacy: null, type: 0,
      owner_id: 'u1', created_at: '2024-06-01T00:00:00Z', modified_at: null, ...values,
    });

    it('transforms the rows and keeps their order', () => {
      let events: any[] = [];
      service.getEvents('tl').subscribe(all => events = all);
      mockRealtime.emitRows('historic_events:tl', [
        row('b', { content: 'Etwas geschah', date_day: 9, date_precision: 'day', date_legacy: 'alt' }), row('a'), row('c'),
      ]);
      expect(events.map(event => event.id)).toEqual(['b', 'a', 'c']);
      expect(events[0]).toEqual(jasmine.objectContaining({
        content: 'Etwas geschah', date: { day: 9, precision: 'day' }, dateLegacy: 'alt',
        owner: 'u1', collection: 'historic_events', access: [],
      }));
      expect(events[0].created instanceof Date).toBeTrue();
    });

    it('asks for every event of the timeline, by in-game date with undated ones first, then by creation', () => {
      service.getEvents('tl').subscribe();
      const query = jasmine.createSpyObj('query', ['select', 'eq', 'order', 'limit']);
      for (const name of ['select', 'eq', 'order']) query[name].and.returnValue(query);
      mockRealtime.watch.calls.mostRecent().args[1](query);
      expect(query.eq).toHaveBeenCalledWith('timeline_id', 'tl');
      expect(query.order.calls.allArgs()).toEqual([
        ['date_day', { ascending: false, nullsFirst: true }],
        ['created_at', { ascending: false }],
      ]);
      expect(query.limit).not.toHaveBeenCalled();
    });
  });

  describe('getTimeline()', () => {
    it('should call realtime.watchOne for a timeline by id', () => {
      service.getTimeline('tl1').subscribe();
      expect(mockRealtime.watchOne).toHaveBeenCalledWith('timelines', 'tl1');
    });

    it('should transform timeline row and include events observable', (done) => {
      service.getTimeline('tl1').subscribe(timeline => {
        expect(timeline.id).toBe('tl1');
        expect(timeline.name).toBe('Main Timeline');
        expect(timeline.owner).toBe('u1');
        expect(timeline.events).toBeDefined();
        done();
      });

      mockRealtime.emitOne('timelines:tl1', { id: 'tl1', name: 'Main Timeline', owner_id: 'u1' });
    });
  });

  describe('store()', () => {
    it('should delegate to DataService.store for events', async () => {
      await service.store({ content: 'New event' } as any, 'e1');
      expect(mockData.store).toHaveBeenCalledWith(
        { content: 'New event' },
        'historic_events',
        'e1',
      );
    });

    it('should write a date as columns and clear the legacy text', async () => {
      await service.store({ date: { day: 3, precision: 'month' }, dateLegacy: 'alt' } as any, 'e1');
      const stored = mockData.store.calls.mostRecent().args[0];
      expect(stored.date_day).toBe(3);
      expect(stored.date_precision).toBe('month');
      expect(stored.date_legacy).toBeNull();
      expect(stored.date).toBeUndefined();
      expect(stored.dateLegacy).toBeUndefined();
    });

    it('should keep the legacy text when the date is null', async () => {
      await service.store({ date: null } as any, 'e1');
      const stored = mockData.store.calls.mostRecent().args[0];
      expect(stored.date_day).toBeNull();
      expect(stored.date_precision).toBeNull();
      expect('date_legacy' in stored).toBe(false);
    });

    it('should leave the date columns and legacy text alone without a date', async () => {
      await service.store({ content: 'x', dateLegacy: 'alt' } as any, 'e1');
      const stored = mockData.store.calls.mostRecent().args[0];
      expect('date_day' in stored).toBe(false);
      expect('date_legacy' in stored).toBe(false);
      expect('dateLegacy' in stored).toBe(false);
    });
  });
});
