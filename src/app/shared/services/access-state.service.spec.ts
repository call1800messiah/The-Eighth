import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { BehaviorSubject, defer, of, throwError } from 'rxjs';

import { AccessStateService, AccessState } from './access-state.service';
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
    api.from.and.returnValue(createMockQueryBuilder({ data, error }));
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
    expect(query.eq).toHaveBeenCalledWith('entity_id', 'doc-1');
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

  it('opens the access form for the item', () => {
    service.edit(item);
    const popover = TestBed.inject(PopoverService) as any;
    expect(popover.showPopover).toHaveBeenCalledWith('Zugriff regeln', jasmine.any(Function),
      { collection: 'people', documentId: 'doc-1', ownerId: 'owner-1' });
  });
});
