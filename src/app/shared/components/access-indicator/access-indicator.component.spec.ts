import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { SimpleChange } from '@angular/core';
import { BehaviorSubject, NEVER, defer, of, throwError } from 'rxjs';

import { AccessIndicatorComponent } from './access-indicator.component';
import { ApiService } from '../../../core/services/api.service';
import { AuthService } from '../../../core/services/auth.service';
import { UserService } from '../../../core/services/user.service';
import { PopoverService } from '../../../core/services/popover.service';
import { RealtimeService } from '../../../core/services/supabase-realtime.service';
import {
  createMockQueryBuilder,
  createMockRealtimeService,
} from '../../../testing/supabase-test-helpers';
import type { User } from '../../../core/models/user';
import type { AccessControlledItem } from '../../../core/models/access-controlled-item';

describe('AccessIndicatorComponent', () => {
  let component: AccessIndicatorComponent;
  let fixture: ComponentFixture<AccessIndicatorComponent>;
  let mockApi: any;
  let mockPopoverVisible$: BehaviorSubject<boolean>;
  let queryBuilder: any;
  let viewer$: BehaviorSubject<any>;

  const gmUser: User = { id: 'gm-1', name: 'GM', isGM: true, viewBanner: true, viewName: true, viewTitle: true };
  const ownerUser: User = { id: 'owner-1', name: 'Owner', isGM: false, viewBanner: true, viewName: true, viewTitle: true };
  const playerA: User = { id: 'player-a', name: 'Alice', isGM: false, viewBanner: true, viewName: true, viewTitle: true };
  const playerB: User = { id: 'player-b', name: 'Bob', isGM: false, viewBanner: true, viewName: true, viewTitle: true };
  // An agent: never shared with, so it must not keep an info from counting as shared with everyone.
  const claude: User = { id: 'claude', name: 'Claude', isGM: false, isAssistant: true, viewBanner: true, viewName: true, viewTitle: true };
  const allUsers = [gmUser, ownerUser, playerA, playerB, claude];

  const item: AccessControlledItem = {
    id: 'doc-1',
    collection: 'people',
    owner: 'owner-1',
    access: [],
  };

  function setupQueryBuilder(data: any[], error: any = null) {
    // Rows of the item under test unless they say otherwise.
    queryBuilder = createMockQueryBuilder({ data: data.map(row => ({ entity_id: 'doc-1', ...row })), error });
    mockApi.from.and.returnValue(queryBuilder);
  }

  beforeEach(async () => {
    viewer$ = new BehaviorSubject<any>({ id: 'owner-1', name: 'Owner', isGM: true });
    mockPopoverVisible$ = new BehaviorSubject<boolean>(false);
    queryBuilder = createMockQueryBuilder({ data: [], error: null });

    mockApi = {
      from: jasmine.createSpy('from').and.returnValue(queryBuilder),
    };

    await TestBed.configureTestingModule({
      declarations: [AccessIndicatorComponent],
      providers: [
        { provide: ApiService, useValue: mockApi },
        {
          provide: AuthService,
          useValue: {
            user: { id: 'owner-1', name: 'Owner', isGM: true, email: 'owner@test.com' },
            user$: viewer$,
          },
        },
        {
          provide: UserService,
          useValue: {
            getUsers: () => of(allUsers),
          },
        },
        {
          provide: PopoverService,
          useValue: {
            isPopoverVisible$: mockPopoverVisible$,
            showPopover: jasmine.createSpy('showPopover'),
          },
        },
        // The component watches document_access via RealtimeService, which
        // injects SUPABASE_CLIENT.
        { provide: RealtimeService, useValue: createMockRealtimeService() },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AccessIndicatorComponent);
    component = fixture.componentInstance;
    component.item = { ...item };
  });

  it('every indicator shares one document_access watch instead of opening a channel each', () => {
    // A channel per list row overruns the server's channel limit per
    // connection, and then the access broadcasts no longer arrive.
    fixture.detectChanges();
    const second = TestBed.createComponent(AccessIndicatorComponent);
    second.componentInstance.item = { ...item, id: 'other' };
    second.detectChanges();

    const realtime = TestBed.inject(RealtimeService) as any;
    const keys = realtime.watch.calls.allArgs()
      .filter((args: any[]) => args[0] === 'document_access')
      .map((args: any[]) => args[2]);
    expect(keys.length).toBe(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });

  it('the shared watch only signals a change and fetches a single cheap row', () => {
    fixture.detectChanges();
    const realtime = TestBed.inject(RealtimeService) as any;
    const queryFn = realtime.watch.calls.mostRecent().args[1];
    const query = jasmine.createSpyObj('query', ['select', 'limit']);
    query.select.and.returnValue(query);
    query.limit.and.returnValue(query);

    queryFn(query);

    expect(query.select).toHaveBeenCalledWith('entity_id');
    expect(query.limit).toHaveBeenCalledWith(1);
  });

  it('keeps listening after the shared watch fails once', fakeAsync(() => {
    let subscriptions = 0;
    const realtime = TestBed.inject(RealtimeService) as any;
    realtime.watch.and.returnValue(defer(() => {
      subscriptions++;
      return subscriptions === 1 ? throwError(() => new Error('network')) : NEVER;
    }));
    spyOn(console, 'error');
    setupQueryBuilder([]);

    fixture.detectChanges();
    tick(5000);

    expect(subscriptions).toBe(2);
  }));

  it('shows the button once the GM role arrives, even though it arrives late', () => {
    component.item = { ...item, owner: 'someone-else' };
    viewer$.next({ id: 'gm-1', name: 'GM', isGM: false });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
    viewer$.next({ id: 'gm-1', name: 'GM', isGM: true });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button')).not.toBeNull();
  });

    it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should show "none" state when no grants exist', fakeAsync(() => {
    setupQueryBuilder([]);
    fixture.detectChanges();
    tick();

    expect(component.accessState).toBe('none');
    // GM and owner always appear in usersWithAccess (implicit access via RLS)
    expect(component.usersWithAccess).toEqual(['GM', 'Owner']);
    expect(mockApi.from).toHaveBeenCalledWith('document_access');
    expect(queryBuilder.eq).toHaveBeenCalledWith('entity_type', 'person');
    expect(queryBuilder.in).toHaveBeenCalledWith('entity_id', ['doc-1']);
  }));

  it('should show "some" state when some non-GM/non-owner users have grants', fakeAsync(() => {
    setupQueryBuilder([{ user_id: 'player-a' }]);
    fixture.detectChanges();
    tick();

    expect(component.accessState).toBe('some');
    expect(component.usersWithAccess).toEqual(['Alice', 'GM', 'Owner']);
  }));

  it('should show "all" state when all non-GM/non-owner users have grants', fakeAsync(() => {
    setupQueryBuilder([{ user_id: 'player-a' }, { user_id: 'player-b' }]);
    fixture.detectChanges();
    tick();

    expect(component.accessState).toBe('all');
    expect(component.usersWithAccess).toContain('Alice');
    expect(component.usersWithAccess).toContain('Bob');
    expect(component.usersWithAccess).toContain('GM');
    expect(component.usersWithAccess).toContain('Owner');
  }));

  it('should show "none" when only GM/owner have implicit access', fakeAsync(() => {
    // GMs and owners are not stored in document_access - they have implicit access via RLS
    setupQueryBuilder([]);
    fixture.detectChanges();
    tick();

    expect(component.accessState).toBe('none');
    expect(component.usersWithAccess).toEqual(['GM', 'Owner']);
  }));

  it('should re-fetch when item changes', fakeAsync(() => {
    setupQueryBuilder([]);
    fixture.detectChanges();
    tick();

    expect(mockApi.from).toHaveBeenCalledTimes(1);

    const newItem: AccessControlledItem = { id: 'doc-2', collection: 'quests', owner: 'owner-1', access: [] };
    setupQueryBuilder([{ entity_id: 'doc-2', user_id: 'player-a' }]);
    component.item = newItem;
    component.ngOnChanges({
      item: new SimpleChange(item, newItem, false),
    });
    tick();

    expect(mockApi.from).toHaveBeenCalledTimes(2);
    expect(queryBuilder.eq).toHaveBeenCalledWith('entity_type', 'quest');
    expect(queryBuilder.in).toHaveBeenCalledWith('entity_id', ['doc-2']);
    expect(component.accessState).toBe('some');
  }));

  it('should re-fetch when popover closes', fakeAsync(() => {
    setupQueryBuilder([]);
    fixture.detectChanges();
    tick();

    expect(mockApi.from).toHaveBeenCalledTimes(1);

    setupQueryBuilder([{ user_id: 'player-a' }, { user_id: 'player-b' }]);
    mockPopoverVisible$.next(true);
    mockPopoverVisible$.next(false);
    tick();

    expect(mockApi.from).toHaveBeenCalledTimes(2);
    expect(component.accessState).toBe('all');
  }));

  it('should handle error by setting state to none', fakeAsync(() => {
    setupQueryBuilder([], { message: 'db error' });
    fixture.detectChanges();
    tick();

    expect(component.accessState).toBe('none');
    expect(component.usersWithAccess).toEqual([]);
  }));

  it('should map collection names using getEntityType', fakeAsync(() => {
    component.item = { id: 'doc-1', collection: 'places', owner: 'owner-1', access: [] };
    setupQueryBuilder([]);
    fixture.detectChanges();
    tick();

    expect(queryBuilder.eq).toHaveBeenCalledWith('entity_type', 'place');
  }));
});
