import { TestBed } from '@angular/core/testing';
import { defer, of } from 'rxjs';

import { TagTargetService, tagRoute } from './tag-target.service';
import { AuthService } from './auth.service';
import { MentionService } from './mention.service';
import { RealtimeService } from './supabase-realtime.service';
import { createMockRealtimeService } from '../../testing/supabase-test-helpers';

describe('TagTargetService', () => {
  let service: TagTargetService;
  let realtime: ReturnType<typeof createMockRealtimeService>;

  let user: any;

  beforeEach(() => {
    user = { id: 'user-1', isGM: false, viewName: true };
    realtime = createMockRealtimeService();
    TestBed.configureTestingModule({
      providers: [
        { provide: RealtimeService, useValue: realtime },
        { provide: AuthService, useValue: { user$: defer(() => of(user)) } },
        {
          provide: MentionService,
          useValue: {
            getTargets: () => of([
              { entityType: 'person', entityId: 'p1', name: 'Katun Drago', owner: 'gm' },
              { entityType: 'note', entityId: 'n1', name: 'Gerücht', searchText: 'am Hafen' },
            ]),
          },
        },
      ],
    });
    service = TestBed.inject(TagTargetService);
  });

  function emitLists(achievements: any[] = [], events: any[] = []) {
    realtime.emitRows('tag-targets:achievements', achievements);
    realtime.emitRows('tag-targets:historic_events', events);
  }

  it('offers the mention targets, the achievements and the historic events, sorted by name', (done) => {
    service.getTargets().subscribe(targets => {
      expect(targets).toEqual([
        { entityType: 'historic_event', entityId: 'h1', name: 'Der Brand im Hafen', searchText: 'Der **Brand** im Hafen' },
        { entityType: 'achievement', entityId: 'a1', name: 'Erster Kampf' },
        { entityType: 'note', entityId: 'n1', name: 'Gerücht', searchText: 'am Hafen' },
        { entityType: 'person', entityId: 'p1', name: 'Katun Drago', searchText: undefined },
      ]);
      done();
    });
    emitLists([{ id: 'a1', name: 'Erster Kampf' }], [{ id: 'h1', content: 'Der **Brand** im Hafen' }]);
  });

  it('cuts the surname for a viewer who may not see it', (done) => {
    user.viewName = false;
    service.getTargetMap().subscribe(targets => {
      expect(targets.get('person:p1')?.name).toBe('Katun');
      done();
    });
    emitLists();
  });

  it('names a historic event by the start of its text', (done) => {
    service.getTargets().subscribe(targets => {
      const event = targets.find(t => t.entityType === 'historic_event');
      expect(event?.name.length).toBeLessThanOrEqual(41);
      expect(event?.name.endsWith('…')).toBeTrue();
      done();
    });
    emitLists([], [{ id: 'h1', content: 'Ein sehr langer Eintrag über die Ereignisse des Jahres im Hafen' }]);
  });

  it('maps them by type and id', (done) => {
    service.getTargetMap().subscribe(targets => {
      expect(targets.get('person:p1')?.name).toBe('Katun Drago');
      expect(targets.has('person:other')).toBeFalse();
      done();
    });
    emitLists();
  });

  it('routes a tag to its entity, and an achievement to its list', () => {
    expect(tagRoute('person', 'p1')).toEqual({ path: '/people/p1' });
    expect(tagRoute('note', 'n1')).toEqual({ path: '/notes', queryParams: { note: 'n1' } });
    expect(tagRoute('achievement', 'a1')).toEqual({ path: '/achievements', queryParams: { achievement: 'a1' } });
    expect(tagRoute('historic_event', 'h1')).toBeNull();
  });
});
