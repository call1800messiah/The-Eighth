import { of, Observable, Subject, BehaviorSubject, EMPTY } from 'rxjs';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';

import { AuthService } from '../core/services/auth.service';
import { ApiService } from '../core/services/api.service';
import { DataService } from '../core/services/data.service';
import { StorageService } from '../core/services/storage.service';
import { NavigationService } from '../core/services/navigation.service';
import { PanelService } from '../core/services/panel.service';
import { UserService } from '../core/services/user.service';
import { UtilService } from '../core/services/util.service';
import { PeopleService } from '../people/services/people.service';
import { PersonPinsService } from '../people/services/person-pins.service';
import { PlaceService } from '../places/services/place.service';
import { QuestsService } from '../quests/services/quests.service';
import { ProjectService } from '../projects/services/project.service';
import { CombatService } from '../combat/services/combat.service';
import { AchievementService } from '../achievements/services/achievement.service';
import { InventoryService } from '../inventory/services/inventory.service';
import { NotesService } from '../notes/services/notes.service';
import { RulesService } from '../rules/services/rules.service';
import type { Rules } from '../rules/models/rules';
import { DiceRollerService } from '../dice/services/dice-roller.service';
import { CampaignService } from '../overview/services/campaign.service';
import { TimelineService } from '../overview/services/timeline.service';

/**
 * Creates a chainable mock Supabase query builder.
 * Each method returns the builder itself so `.from().select().eq().single()` works.
 */
export function createMockQueryBuilder(overrides?: {
  data?: any;
  error?: any;
}) {
  const result = { data: overrides?.data ?? null, error: overrides?.error ?? null };

  const builder: any = {
    select: jasmine.createSpy('select').and.callFake(() => builder),
    insert: jasmine.createSpy('insert').and.callFake(() => builder),
    update: jasmine.createSpy('update').and.callFake(() => builder),
    upsert: jasmine.createSpy('upsert').and.callFake(() => builder),
    delete: jasmine.createSpy('delete').and.callFake(() => builder),
    eq: jasmine.createSpy('eq').and.callFake(() => builder),
    neq: jasmine.createSpy('neq').and.callFake(() => builder),
    in: jasmine.createSpy('in').and.callFake(() => builder),
    is: jasmine.createSpy('is').and.callFake(() => builder),
    not: jasmine.createSpy('not').and.callFake(() => builder),
    order: jasmine.createSpy('order').and.callFake(() => builder),
    limit: jasmine.createSpy('limit').and.callFake(() => builder),
    range: jasmine.createSpy('range').and.callFake(() => builder),
    single: jasmine.createSpy('single').and.callFake(() => builder),
    maybeSingle: jasmine.createSpy('maybeSingle').and.callFake(() => builder),
    // PromiseLike support
    then: jasmine.createSpy('then').and.callFake((resolve: any) => {
      return Promise.resolve(result).then(resolve);
    }),
  };

  return builder;
}


/**
 * Creates a mock SupabaseClient for use in core service specs.
 */
export function createMockSupabaseClient() {
  const queryBuilder = createMockQueryBuilder();

  const authSubject = new Subject<any>();
  const mockSubscription = { unsubscribe: jasmine.createSpy('unsubscribe') };

  return {
    from: jasmine.createSpy('from').and.returnValue(queryBuilder),
    auth: {
      getSession: jasmine.createSpy('getSession').and.returnValue(
        Promise.resolve({ data: { session: null }, error: null })
      ),
      onAuthStateChange: jasmine.createSpy('onAuthStateChange').and.returnValue({
        data: { subscription: mockSubscription },
      }),
      signInWithPassword: jasmine.createSpy('signInWithPassword').and.returnValue(
        Promise.resolve({ data: {}, error: null })
      ),
      signOut: jasmine.createSpy('signOut').and.returnValue(
        Promise.resolve({ error: null })
      ),
    },
    storage: {
      from: jasmine.createSpy('storageFrom').and.returnValue({
        upload: jasmine.createSpy('upload').and.returnValue(
          Promise.resolve({ data: {}, error: null })
        ),
        remove: jasmine.createSpy('remove').and.returnValue(
          Promise.resolve({ data: {}, error: null })
        ),
        getPublicUrl: jasmine.createSpy('getPublicUrl').and.returnValue({
          data: { publicUrl: 'https://example.com/file.jpg' },
        }),
        list: jasmine.createSpy('list').and.returnValue(
          Promise.resolve({ data: [], error: null })
        ),
      }),
    },
    channel: jasmine.createSpy('channel').and.returnValue({
      on: jasmine.createSpy('on').and.returnValue({
        subscribe: jasmine.createSpy('subscribe').and.returnValue({}),
      }),
      subscribe: jasmine.createSpy('subscribe'),
    }),
    removeChannel: jasmine.createSpy('removeChannel'),
    _queryBuilder: queryBuilder,
    _authSubject: authSubject,
  };
}


/**
 * Creates a mock ApiService for feature service specs.
 */
export function createMockApiService() {
  const queryBuilder = createMockQueryBuilder();

  return {
    from: jasmine.createSpy('from').and.returnValue(queryBuilder),
    rpc: jasmine.createSpy('rpc').and.returnValue(
      Promise.resolve({ data: null, error: null })
    ),
    getAuthState: jasmine.createSpy('getAuthState').and.returnValue(of(null)),
    login: jasmine.createSpy('login').and.returnValue(
      Promise.resolve({ data: {}, error: null })
    ),
    logout: jasmine.createSpy('logout').and.returnValue(
      Promise.resolve({ error: null })
    ),
    storage: {
      from: jasmine.createSpy('storageFrom').and.returnValue({
        upload: jasmine.createSpy('upload').and.returnValue(
          Promise.resolve({ data: {}, error: null })
        ),
        remove: jasmine.createSpy('remove').and.returnValue(
          Promise.resolve({ data: {}, error: null })
        ),
        getPublicUrl: jasmine.createSpy('getPublicUrl').and.returnValue({
          data: { publicUrl: 'https://example.com/file.jpg' },
        }),
        list: jasmine.createSpy('list').and.returnValue(
          Promise.resolve({ data: [], error: null })
        ),
      }),
    },
    _queryBuilder: queryBuilder,
  };
}


/**
 * Creates a mock DisplayImageService. Every entity type starts with an empty
 * map, so lists that combine with it emit as soon as their own rows arrive;
 * `emit(type, map)` pushes display images for that type.
 */
export function createMockDisplayImageService() {
  const subjects: Record<string, BehaviorSubject<Map<string, any>>> = {};
  const subject = (type: string) => subjects[type] ??= new BehaviorSubject(new Map());
  return {
    watch: jasmine.createSpy('watch').and.callFake((type: string) => subject(type).asObservable()),
    emit(type: string, images: Map<string, any>) {
      subject(type).next(images);
    },
  };
}


/**
 * Creates a mock RealtimeService for feature service specs.
 * Use `emitRows()` on the returned mock to push data to `watch()` subscribers.
 */
export function createMockRealtimeService() {
  const watchSubjects: Record<string, Subject<any[]>> = {};
  const watchOneSubjects: Record<string, Subject<any>> = {};

  const mock = {
    watch: jasmine.createSpy('watch').and.callFake(
      (_table: string, _queryFn?: any, cacheKey?: string) => {
        const key = cacheKey ?? _table;
        if (!watchSubjects[key]) {
          watchSubjects[key] = new Subject<any[]>();
        }
        return watchSubjects[key].asObservable();
      }
    ),
    watchOne: jasmine.createSpy('watchOne').and.callFake(
      (_table: string, id: string) => {
        const key = `${_table}:${id}`;
        if (!watchOneSubjects[key]) {
          watchOneSubjects[key] = new Subject<any>();
        }
        return watchOneSubjects[key].asObservable();
      }
    ),
    broadcastAccessChange: jasmine.createSpy('broadcastAccessChange'),
    /** Push rows to a `watch()` subscriber by cache key or table name */
    emitRows(key: string, rows: any[]) {
      if (!watchSubjects[key]) {
        watchSubjects[key] = new Subject<any[]>();
      }
      watchSubjects[key].next(rows);
    },
    /** Push a row to a `watchOne()` subscriber by `table:id` */
    emitOne(tableAndId: string, row: any) {
      if (!watchOneSubjects[tableAndId]) {
        watchOneSubjects[tableAndId] = new Subject<any>();
      }
      watchOneSubjects[tableAndId].next(row);
    },
    _watchSubjects: watchSubjects,
    _watchOneSubjects: watchOneSubjects,
  };

  return mock;
}


/**
 * Creates a mock DataService for feature service specs.
 */
export function createMockDataService() {
  return {
    store: jasmine.createSpy('store').and.returnValue(
      Promise.resolve({ success: true, id: 'new-id' })
    ),
    delete: jasmine.createSpy('delete').and.returnValue(
      Promise.resolve(true)
    ),
    getInfos: jasmine.createSpy('getInfos').and.returnValue(of(new Map())),
  };
}


/**
 * Creates a mock AuthService for feature service specs.
 */
export function createMockAuthService() {
  const user = {
    id: 'user-1',
    email: 'test@example.com',
    name: 'Test User',
    isGM: false,
    viewBanner: true,
    viewName: true,
    viewTitle: true,
  };

  return {
    user,
    user$: of(user),
    isLoggedIn: jasmine.createSpy('isLoggedIn').and.returnValue(of(true)),
    login: jasmine.createSpy('login'),
    logout: jasmine.createSpy('logout'),
    redirectUrl: '/',
  };
}


/**
 * Creates a mock StorageService for feature service specs.
 */
export function createMockStorageService() {
  return {
    getDownloadURL: jasmine.createSpy('getDownloadURL').and.callFake(
      (fileName: string) => of(`https://example.com/${fileName}`)
    ),
    getImageURL: jasmine.createSpy('getImageURL').and.callFake(
      (path: string, width: number) => `https://example.com/render/${path}?width=${width}`
    ),
    getPublicURL: jasmine.createSpy('getPublicURL').and.callFake(
      (path: string) => `https://example.com/object/${path}`
    ),
    fitForRendering: jasmine.createSpy('fitForRendering').and.callFake((file: File) => Promise.resolve(file)),
    uploadFile: jasmine.createSpy('uploadFile').and.returnValue(Promise.resolve()),
    delete: jasmine.createSpy('delete').and.returnValue(Promise.resolve()),
    listFiles: jasmine.createSpy('listFiles').and.returnValue(Promise.resolve([])),
  };
}


/**
 * Returns an array of providers for all commonly injected services.
 * Use in component TestBed configs alongside `schemas: [NO_ERRORS_SCHEMA]`.
 */
export function createComponentTestProviders() {
  return [
    { provide: AuthService, useValue: createMockAuthService() },
    { provide: ApiService, useValue: createMockApiService() },
    { provide: DataService, useValue: createMockDataService() },
    { provide: StorageService, useValue: createMockStorageService() },
    {
      provide: NavigationService,
      useValue: {
        pageLabel$: new BehaviorSubject(''),
        showBackButton$: new BehaviorSubject(false),
        navigateBack: jasmine.createSpy('navigateBack'),
        navigateTo: jasmine.createSpy('navigateTo'),
        setPageLabel: jasmine.createSpy('setPageLabel'),
      },
    },
    {
      // The real panel, but forms are only recorded, not opened.
      provide: PanelService,
      useFactory: () => {
        const panel = new PanelService();
        spyOn(panel, 'openForm').and.returnValue(true);
        return panel;
      },
    },
    {
      provide: UserService,
      useValue: { getUsers: () => of([]) },
    },
    {
      provide: UtilService,
      useValue: {
        orderByName: (a: any, b: any) => 0,
        orderByCreated: (a: any, b: any) => 0,
        slugify: (s: string) => s,
        dataURLtoBlob: () => new Blob(),
      },
    },
    {
      provide: PeopleService,
      useValue: {
        getPeople: () => of([]),
        loaded: () => true,
        getPersonById: () => EMPTY,
      },
    },
    {
      provide: PersonPinsService,
      useValue: { watch: () => of([]), toggle: jasmine.createSpy('toggle').and.resolveTo(true) },
    },
    {
      provide: PlaceService,
      useValue: {
        getPlaces: () => of([]),
        getPlaceById: () => EMPTY,
        getPlaceInfos: () => of(new Map()),
      },
    },
    {
      provide: QuestsService,
      useValue: {
        getQuests: () => of([]),
        getQuestById: () => EMPTY,
      },
    },
    {
      provide: ProjectService,
      useValue: { getProjects: () => of([]), loaded: () => true },
    },
    {
      provide: CombatService,
      useValue: {
        getCombatants: () => of([]),
        store: jasmine.createSpy('store').and.returnValue(Promise.resolve()),
        delete: jasmine.createSpy('delete').and.returnValue(Promise.resolve()),
        updateCombatant: jasmine.createSpy('updateCombatant').and.returnValue(Promise.resolve()),
      },
    },
    {
      provide: AchievementService,
      useValue: {
        getAchievements: () => of([]),
        store: jasmine.createSpy('store').and.returnValue(Promise.resolve()),
      },
    },
    {
      provide: InventoryService,
      useValue: {
        getInventory: () => of([]),
        loaded: () => true,
        store: jasmine.createSpy('store').and.returnValue(Promise.resolve()),
      },
    },
    {
      provide: NotesService,
      useValue: {
        getNotes: () => of([]),
        getNotesWithImages: () => of(new Set()),
        loaded: () => true,
        store: jasmine.createSpy('store').and.returnValue(Promise.resolve()),
      },
    },
    {
      provide: RulesService,
      useValue: {
        getDynamicRules: () => of([]),
        loaded: () => true,
        getRulesConfig: () => Promise.resolve<Rules>({
          addableRuleTypes: {},
          allowedAttributes: [],
          calendars: { default: '', list: [] },
          edition: 5,
          hitLocations: {},
          states: [],
        }),
      },
    },
    {
      provide: DiceRollerService,
      useValue: {
        getRecentRolls: () => of([]),
        roll: jasmine.createSpy('roll'),
      },
    },
    {
      provide: CampaignService,
      useValue: {
        getCampaignInfo: () => of(null),
        store: jasmine.createSpy('store').and.returnValue(Promise.resolve()),
      },
    },
    {
      provide: TimelineService,
      useValue: {
        getEvents: () => of([]),
        getTimeline: () => EMPTY,
        store: jasmine.createSpy('store').and.returnValue(Promise.resolve()),
      },
    },
    {
      provide: ActivatedRoute,
      useValue: {
        params: of({}),
        paramMap: of({ get: () => null }),
        queryParamMap: of(convertToParamMap({})),
        snapshot: { paramMap: { get: () => null } },
      },
    },
    {
      provide: Router,
      useValue: {
        navigate: jasmine.createSpy('navigate'),
        navigateByUrl: jasmine.createSpy('navigateByUrl'),
      },
    },
  ];
}
