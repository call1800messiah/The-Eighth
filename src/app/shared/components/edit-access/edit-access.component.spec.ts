import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { EditAccessComponent } from './edit-access.component';
import type { EditAccessProps } from '../../models/edit-access-props';
import { ApiService } from '../../../core/services/api.service';
import { UserService } from '../../../core/services/user.service';
import { RealtimeService } from '../../../core/services/supabase-realtime.service';
import { UiAvatarComponent } from '../../ui/avatar/avatar.component';
import { createMockQueryBuilder, createMockRealtimeService } from '../../../testing/supabase-test-helpers';
import type { User } from '../../../core/models/user';

describe('EditAccessComponent', () => {
  let component: EditAccessComponent;
  let fixture: ComponentFixture<EditAccessComponent>;
  let mockApi: any;
  let queryBuilder: any;
  let realtime: any;
  let closed: boolean[];
  let users$: BehaviorSubject<User[]>;

  const user = (id: string, name: string, more: Partial<User> = {}): User =>
    ({ id, name, isGM: false, viewBanner: true, viewName: true, viewTitle: true, ...more });
  const users = [
    user('user-1', 'Alice'), user('user-2', 'Bob'),
    user('user-3', 'Gamemaster', { isGM: true }), user('claude', 'Claude', { isAssistant: true }),
  ];

  /** Opens the form on what the database answers. */
  async function open(granted: string[], props: Partial<EditAccessProps> = {}, error: any = null) {
    queryBuilder = createMockQueryBuilder({ data: error ? null : granted.map(user_id => ({ user_id })), error });
    mockApi.from.and.returnValue(queryBuilder);
    component.props = { collection: 'people', documentId: 'doc-1', ...props };
    await settle();
  }

  async function settle() {
    fixture.detectChanges();
    // Past every promise of the mocked API.
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  const root = () => fixture.nativeElement as HTMLElement;
  const rows = () => [...root().querySelectorAll('li')].map(row => {
    const box = row.querySelector('input')!;
    return [row.querySelector('.name')!.textContent, box.checked, box.disabled];
  });
  const button = (label: string) =>
    [...root().querySelectorAll('button')].find(b => b.textContent!.trim() === label) as HTMLButtonElement;
  const box = (name: string) =>
    [...root().querySelectorAll('li')].find(row => row.querySelector('.name')!.textContent === name)!.querySelector('input')!;
  const savedIds = () => mockApi.rpc.calls.mostRecent().args[1].p_user_ids;

  beforeEach(async () => {
    mockApi = {
      from: jasmine.createSpy('from'),
      rpc: jasmine.createSpy('rpc').and.resolveTo({ data: ['person'], error: null }),
    };
    realtime = createMockRealtimeService();
    users$ = new BehaviorSubject(users);

    await TestBed.configureTestingModule({
      declarations: [EditAccessComponent],
      imports: [UiAvatarComponent],
      providers: [
        { provide: ApiService, useValue: mockApi },
        { provide: UserService, useValue: { getUsers: () => users$ } },
        { provide: RealtimeService, useValue: realtime },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(EditAccessComponent);
    component = fixture.componentInstance;
    closed = [];
    component.dismissPopover.subscribe(value => closed.push(value));
  });

  it('reads the access of the entity type behind the collection', async () => {
    await open([], { collection: 'places', documentId: 'doc-2' });
    expect(mockApi.from).toHaveBeenCalledWith('document_access');
    expect(queryBuilder.eq).toHaveBeenCalledWith('entity_type', 'place');
    expect(queryBuilder.eq).toHaveBeenCalledWith('entity_id', 'doc-2');
  });

  it('ticks who has access; the GM always does and agents are not offered', async () => {
    await open(['user-1']);
    expect(rows()).toEqual([['Spielleitung', true, true], ['Alice', true, false], ['Bob', false, false]]);
  });

  it('shows the owner as fixed and saves no row for them', async () => {
    await open(['user-2'], { ownerId: 'user-1' });
    expect(rows()[1]).toEqual(['Alice', true, true]);

    button('Speichern').click();
    await settle();
    expect(savedIds()).toEqual(['user-2']);
  });

  it('saves the ticked users in one call and broadcasts every returned type', async () => {
    mockApi.rpc.and.resolveTo({ data: ['person', 'image'], error: null });
    await open(['user-1']);
    box('Alice').click();
    box('Bob').click();
    button('Speichern').click();
    await settle();

    expect(mockApi.rpc).toHaveBeenCalledOnceWith('set_entity_access', {
      p_entity_type: 'person', p_entity_id: 'doc-1', p_user_ids: ['user-2'],
    });
    expect(realtime.broadcastAccessChange).toHaveBeenCalledWith('person');
    expect(realtime.broadcastAccessChange).toHaveBeenCalledWith('image');
    expect(closed).toEqual([true]);
  });

  it('does not touch document_access directly on save', async () => {
    await open([]);
    await component.save();
    expect(queryBuilder.delete).not.toHaveBeenCalled();
    expect(queryBuilder.insert).not.toHaveBeenCalled();
  });

  it('gives access to all or to nobody', async () => {
    await open(['user-1']);
    button('Allen geben').click();
    await settle();
    expect(rows().map(row => row[1])).toEqual([true, true, true]);

    button('Niemandem').click();
    await settle();
    expect(rows().map(row => row[1])).toEqual([true, false, false]);
    await component.save();
    expect(savedIds()).toEqual([]);
  });

  it('cannot save when the access could not be read, which would revoke it from everyone', async () => {
    spyOn(console, 'error');
    await open([], {}, { message: 'offline' });
    expect(root().textContent).toContain('konnte nicht gelesen werden');
    expect(button('Speichern').disabled).toBeTrue();
    expect(button('Allen geben').disabled).toBeTrue();
    await component.save();
    expect(mockApi.rpc).not.toHaveBeenCalled();
  });

  it('cannot save before the users are there, which would revoke it from everyone', async () => {
    users$.next([]);
    await open(['user-1']);
    expect(button('Speichern').disabled).toBeTrue();
    await component.save();
    expect(mockApi.rpc).not.toHaveBeenCalled();

    users$.next(users);
    await settle();
    button('Speichern').click();
    await settle();
    expect(savedIds()).toEqual(['user-1']);
  });

  it('stays open with a message when saving fails', async () => {
    mockApi.rpc.and.resolveTo({ data: null, error: { message: 'denied' } });
    spyOn(console, 'error');
    await open(['user-1']);
    button('Speichern').click();
    await settle();

    expect(root().textContent).toContain('Der Zugriff wurde nicht geändert.');
    expect(realtime.broadcastAccessChange).not.toHaveBeenCalled();
    expect(closed).toEqual([]);
    expect(button('Speichern').disabled).toBeFalse();
  });

  it('closes without saving on Abbrechen', async () => {
    await open(['user-1']);
    button('Abbrechen').click();
    expect(closed).toEqual([false]);
    expect(mockApi.rpc).not.toHaveBeenCalled();
  });
});
