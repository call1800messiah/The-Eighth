import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { LiveSessionService } from './live-session.service';
import { AuthService } from './auth.service';
import { RealtimeService } from './supabase-realtime.service';
import { createMockRealtimeService } from '../../testing/supabase-test-helpers';

describe('LiveSessionService', () => {
  let realtime: ReturnType<typeof createMockRealtimeService>;
  let user$: BehaviorSubject<any>;

  function create(user: any): LiveSessionService {
    realtime = createMockRealtimeService();
    user$ = new BehaviorSubject<any>(user);
    TestBed.configureTestingModule({
      providers: [
        { provide: RealtimeService, useValue: realtime },
        { provide: AuthService, useValue: { user$ } },
      ],
    });
    return TestBed.inject(LiveSessionService);
  }

  it('reports the running session of a GM with its flow title', () => {
    const live = create({ id: 'gm', isGM: true });
    realtime.emitRows('live-session', [{ flow_id: 'f1', flows: { title: 'Tag 6' } }]);
    expect(live.live()).toEqual({ flowId: 'f1', title: 'Tag 6' });
  });

  it('reports nothing when no session runs', () => {
    const live = create({ id: 'gm', isGM: true });
    realtime.emitRows('live-session', []);
    expect(live.live()).toBeNull();
  });

  it('falls back to "Session" for a flow without a title', () => {
    const live = create({ id: 'gm', isGM: true });
    realtime.emitRows('live-session', [{ flow_id: 'f1', flows: { title: null } }]);
    expect(live.live()).toEqual({ flowId: 'f1', title: 'Session' });
  });

  it('does not watch for players, who cannot read sessions', () => {
    const live = create({ id: 'p', isGM: false });
    expect(live.live()).toBeNull();
    expect(realtime.watch).not.toHaveBeenCalled();
  });

  it('watches running sessions, newest first', () => {
    const live = create({ id: 'gm', isGM: true });
    live.live();
    const [table, queryFn, cacheKey, triggers] = realtime.watch.calls.mostRecent().args;
    expect(table).toBe('beat_sessions');
    expect(cacheKey).toBe('live-session');
    expect(triggers).toEqual(['beat_sessions', 'flows']);
    const query = jasmine.createSpyObj('query', ['select', 'is', 'order', 'limit']);
    query.select.and.returnValue(query);
    query.is.and.returnValue(query);
    query.order.and.returnValue(query);
    query.limit.and.returnValue(query);
    queryFn(query);
    expect(query.is).toHaveBeenCalledWith('paused_at', null);
    expect(query.order).toHaveBeenCalledWith('started_at', { ascending: false });
    expect(query.limit).toHaveBeenCalledWith(1);
  });

  it('reports nothing, instead of throwing, when the fetch fails', () => {
    const live = create({ id: 'gm', isGM: true });
    realtime._watchSubjects['live-session'].error(new Error('network'));
    expect(() => live.live()).not.toThrow();
    expect(live.live()).toBeNull();
  });

  it('watches again after a failed fetch, at the next sign-in', () => {
    const live = create({ id: 'gm', isGM: true });
    realtime._watchSubjects['live-session'].error(new Error('network'));
    delete realtime._watchSubjects['live-session'];
    user$.next({ id: 'p', isGM: false });
    user$.next({ id: 'gm', isGM: true });
    realtime.emitRows('live-session', [{ flow_id: 'f2', flows: { title: 'Tag 7' } }]);
    expect(live.live()).toEqual({ flowId: 'f2', title: 'Tag 7' });
  });
});
