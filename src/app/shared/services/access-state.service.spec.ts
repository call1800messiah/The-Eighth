import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { BehaviorSubject, defer, of, throwError } from 'rxjs';

import { AccessStateService, AccessState, MemberAccess } from './access-state.service';
import { ApiService } from '../../core/services/api.service';
import { PopoverService } from '../../core/services/popover.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { UserService } from '../../core/services/user.service';
import type { AccessControlledItem } from '../../core/models/access-controlled-item';
import type { User } from '../../core/models/user';
import { createMockQueryBuilder, createMockRealtimeService } from '../../testing/supabase-test-helpers';

describe('AccessStateService', () => {
  const user = (id: string, name: string, extra: Partial<User> = {}): User =>
    ({ id, name, isGM: false, viewBanner: true, viewName: true, viewTitle: true, ...extra });
  const gm = user('gm-1', 'GM', { isGM: true });
  const owner = user('owner-1', 'Owner');
  const alice = user('player-a', 'Alice');
  const bob = user('player-b', 'Bob');
  const claude = user('claude', 'Claude', { isAssistant: true });
  const item: AccessControlledItem = { id: 'doc-1', collection: 'people', owner: 'owner-1', access: [] };

  let api: { from: jasmine.Spy };
  let realtime: ReturnType<typeof createMockRealtimeService>;
  let popoverVisible$: BehaviorSubject<boolean>;
  let service: AccessStateService;

  function rows(data: any[], error: any = null) {
    api.from.and.returnValue(createMockQueryBuilder({ data: data.map(row => ({ entity_id: 'doc-1', ...row })), error }));
  }

  beforeEach(() => {
    api = { from: jasmine.createSpy('from') };
    rows([]);
    realtime = createMockRealtimeService();
    popoverVisible$ = new BehaviorSubject(false);
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: api },
        { provide: RealtimeService, useValue: realtime },
        { provide: UserService, useValue: { getUsers: () => of([gm, owner, alice, bob, claude]) } },
        { provide: PopoverService, useValue: { isPopoverVisible$: popoverVisible$, showPopover: jasmine.createSpy('showPopover') } },
      ],
    });
    service = TestBed.inject(AccessStateService);
  });

  function latest(): AccessState | undefined {
    let state: AccessState | undefined;
    service.watch(item).subscribe(s => state = s).add(() => undefined);
    tick();
    return state;
  }

  it('is none when only the GM and the owner see it', fakeAsync(() => {
    expect(latest()).toEqual({ state: 'none', names: ['GM', 'Owner'], sharedWith: [], ownerName: 'Owner' });
  }));

  it('is some when some players were given access', fakeAsync(() => {
    rows([{ user_id: 'player-a' }]);
    expect(latest()).toEqual({ state: 'some', names: ['Alice', 'GM', 'Owner'], sharedWith: ['Alice'], ownerName: 'Owner' });
  }));

  it('is all when every player was given access (agents do not count)', fakeAsync(() => {
    rows([{ user_id: 'player-a' }, { user_id: 'player-b' }]);
    expect(latest()?.state).toBe('all');
    expect(latest()?.sharedWith).toEqual(['Alice', 'Bob']);
  }));

  it('is none when the access cannot be read', fakeAsync(() => {
    rows([], { message: 'nope' });
    expect(latest()).toEqual({ state: 'none', names: [], sharedWith: [], ownerName: '' });
  }));

  it('reads the access rows of the item by its entity type', fakeAsync(() => {
    latest();
    const query = api.from.calls.mostRecent().returnValue;
    expect(api.from).toHaveBeenCalledWith('document_access');
    expect(query.eq).toHaveBeenCalledWith('entity_type', 'person');
    expect(query.in).toHaveBeenCalledWith('entity_id', ['doc-1']);
  }));

  it('reads the items of a list in one query per type, and gives each its own rows', fakeAsync(() => {
    rows([{ user_id: 'player-a' }]);
    const states: Record<string, string> = {};
    for (const id of ['doc-1', 'doc-2']) {
      service.watch({ ...item, id }).subscribe(s => states[id] = s.state);
    }
    service.watch({ ...item, id: 'place-1', collection: 'places' }).subscribe();
    tick();
    expect(api.from).toHaveBeenCalledTimes(2);
    expect(states).toEqual({ 'doc-1': 'some', 'doc-2': 'none' });
  }));

  it('splits a long list, so no request gets too long', fakeAsync(() => {
    for (let i = 0; i < 101; i++) service.watch({ ...item, id: `doc-${i}` }).subscribe();
    tick();
    expect(api.from).toHaveBeenCalledTimes(2);
  }));

  it('reads again when access changes anywhere, through one shared watch', fakeAsync(() => {
    let state: AccessState | undefined;
    service.watch(item).subscribe(s => state = s);
    service.watch({ ...item, id: 'doc-2' }).subscribe();
    tick();
    expect(realtime.watch.calls.allArgs().every(args => args[2] === 'access-indicators')).toBeTrue();
    realtime.emitRows('access-indicators', [{}]); // the watch's own first read
    rows([{ user_id: 'player-a' }]);
    realtime.emitRows('access-indicators', [{}]);
    tick();
    expect(state?.state).toBe('some');
  }));

  it('reads once when it appears, not again for the watch\'s own first read', fakeAsync(() => {
    service.watch(item).subscribe();
    realtime.emitRows('access-indicators', [{}]);
    tick();
    expect(api.from).toHaveBeenCalledTimes(1);
  }));

  it('names the creator', fakeAsync(() => {
    expect(latest()?.ownerName).toBe('Owner');
  }));

  it('reads again when an access form closes', fakeAsync(() => {
    let state: AccessState | undefined;
    service.watch(item).subscribe(s => state = s);
    tick();
    rows([{ user_id: 'player-a' }]);
    popoverVisible$.next(true);
    popoverVisible$.next(false);
    tick();
    expect(state?.state).toBe('some');
  }));

  it('keeps working after the user list fails once', fakeAsync(() => {
    let calls = 0;
    const users = TestBed.inject(UserService) as any;
    users.getUsers = () => defer(() => ++calls === 1 ? throwError(() => new Error('network')) : of([gm, owner, alice, bob]));
    let state: AccessState | undefined;
    let failed = false;
    service.watch(item).subscribe({ next: s => state = s, error: () => failed = true });
    tick(5000);
    expect(failed).toBeFalse();
    expect(state?.state).toBe('none');
  }));

  describe('several items', () => {
    const ids = ['i1', 'i2', 'i3'];
    const owners = { i1: 'player-a', i2: 'gm-1', i3: 'gm-1' };

    function members(): MemberAccess[] | null | undefined {
      let result: MemberAccess[] | null | undefined;
      service.watchMany('image', ids, owners).subscribe(m => result = m);
      tick();
      return result;
    }

    it('counts for every player how many of the items they see, by rows and ownership', fakeAsync(() => {
      rows([{ entity_id: 'i2', user_id: 'player-a' }, { entity_id: 'i3', user_id: 'player-b' }]);
      const result = members()!;
      expect(result.map(m => [m.user.name, m.seen, m.total])).toEqual([
        ['Alice', 2, 3],
        ['Bob', 1, 3],
        ['Owner', 0, 3],
      ]);
    }));

    it('is unknown (null), not "nobody", when the access cannot be read', fakeAsync(() => {
      spyOn(console, 'error');
      rows([], { message: 'boom' });
      expect(members()).toBeNull();
    }));

    it('leaves out GMs and agents', fakeAsync(() => {
      expect(members()!.map(m => m.user.id)).not.toContain('gm-1');
      expect(members()!.map(m => m.user.id)).not.toContain('claude');
    }));

    it('reads the access rows of all items in one query', fakeAsync(() => {
      members();
      const query = api.from.calls.mostRecent().returnValue;
      expect(query.eq).toHaveBeenCalledWith('entity_type', 'image');
      expect(query.in).toHaveBeenCalledWith('entity_id', ids);
    }));

    it('splits a large selection, so no request gets too long', fakeAsync(() => {
      const many = Array.from({ length: 210 }, (_, i) => `i${i}`);
      const builders: any[] = [];
      api.from.and.callFake(() => {
        const builder = createMockQueryBuilder({ data: [] });
        builder.in.and.callFake((_: string, asked: string[]) => {
          builder.then.and.callFake((resolve: any) =>
            Promise.resolve({ data: asked.map(id => ({ entity_id: id, user_id: 'player-a' })), error: null }).then(resolve));
          return builder;
        });
        builders.push(builder);
        return builder;
      });
      let result: MemberAccess[] | null | undefined;
      service.watchMany('image', many, {}).subscribe(m => result = m);
      tick();
      expect(builders.map(b => b.in.calls.mostRecent().args[1].length)).toEqual([100, 100, 10]);
      expect(result!.find(m => m.user.name === 'Alice')!.seen).toBe(210);
    }));

    it('reads on when the database cuts the rows off', fakeAsync(() => {
      const first = Array.from({ length: 1000 }, () => ({ entity_id: 'i1', user_id: 'player-a' }));
      api.from.and.returnValues(
        createMockQueryBuilder({ data: first }),
        createMockQueryBuilder({ data: [{ entity_id: 'i2', user_id: 'player-b' }] }),
      );
      const result = members()!;
      expect(api.from.calls.mostRecent().returnValue.range).toHaveBeenCalledWith(1000, 1999);
      expect(result.find(m => m.user.name === 'Bob')!.seen).toBe(1);
    }));

    it('changes them in one call and broadcasts each changed type', async () => {
      (api as any).rpc = jasmine.createSpy('rpc').and.resolveTo({ data: ['image', 'person'], error: null });
      const ok = await service.changeMany('image', ids, ['player-b'], ['player-a']);
      expect(ok).toBeTrue();
      expect((api as any).rpc).toHaveBeenCalledWith('change_entities_access', {
        p_entity_type: 'image', p_entity_ids: ids, p_grant: ['player-b'], p_revoke: ['player-a'],
      });
      expect(realtime.broadcastAccessChange).toHaveBeenCalledWith('image');
      expect(realtime.broadcastAccessChange).toHaveBeenCalledWith('person');
    });

    it('reports a refused change', async () => {
      (api as any).rpc = jasmine.createSpy('rpc').and.resolveTo({ data: null, error: { message: 'denied' } });
      spyOn(console, 'error');
      expect(await service.changeMany('image', ids, ['player-b'], [])).toBeFalse();
      expect(realtime.broadcastAccessChange).not.toHaveBeenCalled();
    });
  });

  it('opens the access form for the item', () => {
    service.edit(item);
    const popover = TestBed.inject(PopoverService) as any;
    expect(popover.showPopover).toHaveBeenCalledWith('Zugriff regeln', jasmine.any(Function),
      { collection: 'people', documentId: 'doc-1', ownerId: 'owner-1' });
  });
});
