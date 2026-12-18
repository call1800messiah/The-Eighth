import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { of } from 'rxjs';

import { EditAccessComponent } from './edit-access.component';
import { ApiService } from '../../../core/services/api.service';
import { UserService } from '../../../core/services/user.service';
import { RealtimeService } from '../../../core/services/supabase-realtime.service';
import {
  createMockQueryBuilder,
  createMockRealtimeService,
} from '../../../testing/supabase-test-helpers';
import type { User } from '../../../core/models/user';

describe('EditAccessComponent', () => {
  let component: EditAccessComponent;
  let fixture: ComponentFixture<EditAccessComponent>;
  let mockApi: any;
  let queryBuilder: any;

  const users: User[] = [
    { id: 'user-1', name: 'Alice', isGM: false, viewBanner: true, viewName: true, viewTitle: true },
    { id: 'user-2', name: 'Bob', isGM: false, viewBanner: true, viewName: true, viewTitle: true },
    { id: 'user-3', name: 'GM', isGM: true, viewBanner: true, viewName: true, viewTitle: true },
    { id: 'claude', name: 'Claude', isGM: false, isAssistant: true, viewBanner: true, viewName: true, viewTitle: true },
  ];

  function setupQueryBuilder(data: any[], error: any = null) {
    queryBuilder = createMockQueryBuilder({ data, error });
    mockApi.from.and.returnValue(queryBuilder);
  }

  beforeEach(async () => {
    queryBuilder = createMockQueryBuilder({ data: [], error: null });

    mockApi = {
      from: jasmine.createSpy('from').and.returnValue(queryBuilder),
      rpc: jasmine.createSpy('rpc').and.returnValue(Promise.resolve({ data: ['person'], error: null })),
    };

    await TestBed.configureTestingModule({
      declarations: [EditAccessComponent],
      providers: [
        { provide: ApiService, useValue: mockApi },
        {
          provide: UserService,
          useValue: {
            getUsers: () => of(users),
          },
        },
        // The component injects RealtimeService (for broadcastAccessChange),
        // which injects SUPABASE_CLIENT.
        { provide: RealtimeService, useValue: createMockRealtimeService() },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EditAccessComponent);
    component = fixture.componentInstance;
    component.props = { collection: 'people', documentId: 'doc-1' };
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should query document_access with mapped entity_type on init', fakeAsync(() => {
    setupQueryBuilder([{ user_id: 'user-1' }]);
    fixture.detectChanges();
    tick();

    expect(mockApi.from).toHaveBeenCalledWith('document_access');
    expect(queryBuilder.eq).toHaveBeenCalledWith('entity_type', 'person');
    expect(queryBuilder.eq).toHaveBeenCalledWith('entity_id', 'doc-1');
  }));

  it('should map places collection to place entity_type', fakeAsync(() => {
    component.props = { collection: 'places', documentId: 'doc-2' };
    setupQueryBuilder([]);
    fixture.detectChanges();
    tick();

    expect(queryBuilder.eq).toHaveBeenCalledWith('entity_type', 'place');
  }));

  it('should populate selected checkboxes from existing grants', fakeAsync(() => {
    setupQueryBuilder([{ user_id: 'user-1' }]);
    fixture.detectChanges();
    tick();

    expect(component.selected['user-1']).toBe(true);
    expect(component.selected['user-2']).toBe(false);
    // GM is always checked (implicit access via RLS)
    expect(component.selected['user-3']).toBe(true);
  }));

  it('does not offer agents for sharing', fakeAsync(() => {
    setupQueryBuilder([]);
    fixture.detectChanges();
    tick();

    // The template lists exactly `users`.
    expect(component.users.map(u => u.name)).toEqual(['Alice', 'Bob', 'GM']);
    expect(component.selected['claude']).toBeUndefined();
  }));

  it('save() calls set_entity_access and broadcasts every returned type', fakeAsync(() => {
    component.props = { collection: 'people', documentId: 'id1', ownerId: 'u1' };
    setupQueryBuilder([]);
    fixture.detectChanges();
    tick();

    // GM (user-3) and the owner are checked but have access without a row.
    component.selected = { 'u1': true, 'u2': true, 'user-1': false, 'user-3': true };
    mockApi.rpc.and.returnValue(Promise.resolve({ data: ['person', 'image'], error: null }));
    const realtime = TestBed.inject(RealtimeService) as any;

    component.save();
    tick();

    expect(mockApi.rpc).toHaveBeenCalledWith('set_entity_access', {
      p_entity_type: 'person', p_entity_id: 'id1', p_user_ids: ['u2'],
    });
    expect(realtime.broadcastAccessChange).toHaveBeenCalledWith('person');
    expect(realtime.broadcastAccessChange).toHaveBeenCalledWith('image');
  }));

  it('does not touch document_access directly on save', fakeAsync(() => {
    setupQueryBuilder([]);
    fixture.detectChanges();
    tick();

    component.selected = { 'user-1': true };
    const saveBuilder = createMockQueryBuilder({ data: null, error: null });
    mockApi.from.and.returnValue(saveBuilder);

    component.save();
    tick();

    expect(saveBuilder.delete).not.toHaveBeenCalled();
    expect(saveBuilder.insert).not.toHaveBeenCalled();
    expect(mockApi.rpc).toHaveBeenCalledWith('set_entity_access', {
      p_entity_type: 'person', p_entity_id: 'doc-1', p_user_ids: ['user-1'],
    });
  }));

  it('keeps the popover open when saving fails', fakeAsync(() => {
    setupQueryBuilder([]);
    fixture.detectChanges();
    tick();

    component.selected = { 'user-1': true };
    mockApi.rpc.and.returnValue(Promise.resolve({ data: null, error: { message: 'denied' } }));
    const realtime = TestBed.inject(RealtimeService) as any;
    spyOn(console, 'error');
    spyOn(component.dismissPopover, 'emit');

    component.save();
    tick();

    expect(realtime.broadcastAccessChange).not.toHaveBeenCalled();
    expect(component.dismissPopover.emit).not.toHaveBeenCalled();
  }));

  it('should dismiss popover after save', fakeAsync(() => {
    setupQueryBuilder([]);
    fixture.detectChanges();
    tick();

    component.selected = { 'user-1': false };
    const saveBuilder = createMockQueryBuilder({ data: null, error: null });
    mockApi.from.and.returnValue(saveBuilder);

    spyOn(component.dismissPopover, 'emit');
    component.save();
    tick();

    expect(component.dismissPopover.emit).toHaveBeenCalledWith(true);
  }));

  it('should allow access for all users', fakeAsync(() => {
    setupQueryBuilder([]);
    fixture.detectChanges();
    tick();

    component.selected = { 'user-1': false, 'user-2': false, 'user-3': false };
    component.allowAccessForAll();

    expect(component.selected['user-1']).toBe(true);
    expect(component.selected['user-2']).toBe(true);
    expect(component.selected['user-3']).toBe(true);
  }));
});
