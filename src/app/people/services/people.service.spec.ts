import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';

import { PeopleService } from './people.service';
import { ApiService } from '../../core/services/api.service';
import { DataService } from '../../core/services/data.service';
import { PlaceService } from '../../places/services/place.service';
import { RulesService } from '../../rules/services/rules.service';
import { StorageService } from '../../core/services/storage.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { DisplayImageService } from '../../core/services/display-image.service';
import {
  createMockApiService,
  createMockDataService,
  createMockDisplayImageService,
  createMockQueryBuilder,
  createMockRealtimeService,
  createMockStorageService,
} from '../../testing/supabase-test-helpers';

describe('PeopleService', () => {
  let service: PeopleService;
  let mockApi: ReturnType<typeof createMockApiService>;
  let mockData: ReturnType<typeof createMockDataService>;
  let mockRealtime: ReturnType<typeof createMockRealtimeService>;
  let mockStorage: ReturnType<typeof createMockStorageService>;
  let mockDisplayImages: ReturnType<typeof createMockDisplayImageService>;
  let mockPlaces: any;
  let mockRules: any;
  let places$: BehaviorSubject<any[]>;
  let rules$: BehaviorSubject<any[]>;

  const mockPlacesList = [
    { id: 'loc1', name: 'Gareth' },
    { id: 'loc2', name: 'Havena' },
  ];

  const mockRulesList = [
    { id: 'adv1', name: 'Lucky', type: 'advantage' },
    { id: 'dis1', name: 'Unlucky', type: 'disadvantage' },
    { id: 'skill1', name: 'Climbing', type: 'skill', attributeOne: 'MU', attributeTwo: 'GE', attributeThree: 'KK', category: 'Körperliche Talente', encumbrance: 'BE-2' },
    { id: 'spell1', name: 'Fireball', type: 'spell', attributeOne: 'KL', attributeTwo: 'IN', attributeThree: 'CH', category: 'Kampf' },
    { id: 'feat1', name: 'Combat Reflexes', type: 'feat', category: 'Kampf' },
    { id: 'cantrip1', name: 'Light', type: 'cantrip', category: 'Licht' },
    { id: 'liturgy1', name: 'Blessing', type: 'liturgy', attributeOne: 'MU', attributeTwo: 'IN', attributeThree: 'CH', category: 'Segen' },
  ];

  beforeEach(() => {
    mockApi = createMockApiService();
    mockData = createMockDataService();
    mockRealtime = createMockRealtimeService();
    mockStorage = createMockStorageService();
    mockDisplayImages = createMockDisplayImageService();
    places$ = new BehaviorSubject(mockPlacesList);
    rules$ = new BehaviorSubject(mockRulesList);
    mockPlaces = {
      getPlaces: jasmine.createSpy('getPlaces').and.returnValue(places$),
    };
    mockRules = {
      getDynamicRules: jasmine.createSpy('getDynamicRules').and.returnValue(rules$),
      getRulesConfig: jasmine.createSpy('getRulesConfig').and.returnValue(
        Promise.resolve({ edition: 5, allowedAttributes: [] })
      ),
    };

    TestBed.configureTestingModule({
      providers: [
        PeopleService,
        { provide: ApiService, useValue: mockApi },
        { provide: DataService, useValue: mockData },
        { provide: PlaceService, useValue: mockPlaces },
        { provide: RulesService, useValue: mockRules },
        { provide: StorageService, useValue: mockStorage },
        { provide: RealtimeService, useValue: mockRealtime },
        { provide: DisplayImageService, useValue: mockDisplayImages },
      ],
    });
    service = TestBed.inject(PeopleService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  function emitPeople(rows: any[]) {
    mockRealtime.emitRows('people', rows);
  }

  function basePerson(overrides: any = {}) {
    return {
      id: 'per1', name: 'Alice', owner_id: 'u1', pc: true,
      birth_day: null, birth_precision: null, birthday_legacy: null, birthyear_legacy: null,
      culture: null, death_day: null, death_precision: null, deathday_legacy: null,
      height: null, profession: null, race: null, title: null, xp: 0, xp_spent: null,
      image: '', banner: '', location_id: null,
      person_advantages: [], person_cantrips: [], person_disadvantages: [],
      person_feats: [], person_liturgies: [], person_skills: [],
      person_spells: [], person_attributes: [], person_tags: [],
      person_relationships: [],
      ...overrides,
    };
  }

  describe('getPeople()', () => {
    it('should call realtime.watch for people table with joins', () => {
      service.getPeople().subscribe();
      expect(mockRealtime.watch).toHaveBeenCalledWith(
        'people',
        jasmine.any(Function),
        'people',
        // Junction tables: a capability or attribute write changes no `people`
        // row, so each must trigger the re-fetch itself.
        [
          'person_attributes',
          'person_advantages',
          'person_cantrips',
          'person_disadvantages',
          'person_feats',
          'person_liturgies',
          'person_skills',
          'person_spells',
          'person_tags',
        ],
      );
    });

    it('should transform basic person fields', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0]).toEqual(jasmine.objectContaining({
          id: 'per1',
          name: 'Alice',
          owner: 'u1',
          pc: true,
          collection: 'people',
          xp: 100,
        }));
        expect(people[0].access).toEqual([]);
        done();
      });

      emitPeople([basePerson({ xp: 100 })]);
    });

    it('should map xp_spent to xpSpent, keeping null when untracked', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people.find(p => p.id === 'per1').xpSpent).toBe(40);
        expect(people.find(p => p.id === 'per2').xpSpent).toBeNull();
        done();
      });

      emitPeople([
        basePerson({ xp: 100, xp_spent: 40 }),
        basePerson({ id: 'per2', name: 'Bob' }),
      ]);
    });

    it('should resolve advantages from junction table', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].advantages.length).toBe(1);
        expect(people[0].advantages[0]).toEqual(jasmine.objectContaining({
          id: 'adv1', name: 'Lucky',
        }));
        done();
      });

      emitPeople([basePerson({
        person_advantages: [{ rule_id: 'adv1', level: 'II', details: 'test' }],
      })]);
    });

    it('should include level and details on advantages', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].advantages[0].level).toBe('II');
        expect(people[0].advantages[0].details).toBe('test');
        done();
      });

      emitPeople([basePerson({
        person_advantages: [{ rule_id: 'adv1', level: 'II', details: 'test' }],
      })]);
    });

    it('should resolve disadvantages from junction table', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].disadvantages.length).toBe(1);
        expect(people[0].disadvantages[0].name).toBe('Unlucky');
        done();
      });

      emitPeople([basePerson({
        person_disadvantages: [{ rule_id: 'dis1', level: 1, details: null }],
      })]);
    });

    it('resolves holders when the rules arrive after the people', () => {
      rules$.next([]);
      let name: string | undefined;
      service.getPeople().subscribe(people => name = people[0]?.skills?.[0]?.name);
      emitPeople([basePerson({ person_skills: [{ rule_id: 'skill1', value: 8 }] })]);
      expect(name).toBeUndefined();
      rules$.next(mockRulesList);
      expect(name).toBe('Climbing');
    });

    it('should resolve skills with attribute mappings', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].skills.length).toBe(1);
        expect(people[0].skills[0]).toEqual(jasmine.objectContaining({
          id: 'skill1',
          name: 'Climbing',
          value: 8,
          attributeOne: 'MU',
          attributeTwo: 'GE',
          attributeThree: 'KK',
        }));
        done();
      });

      emitPeople([basePerson({
        person_skills: [{ rule_id: 'skill1', value: 8 }],
      })]);
    });

    it('carries each rule category, and the encumbrance of a skill', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        const [person] = people;
        expect(person.skills[0].category).toBe('Körperliche Talente');
        expect(person.skills[0].encumbrance).toBe('BE-2');
        expect(person.spells[0].category).toBe('Kampf');
        expect(person.feats[0].category).toBe('Kampf');
        expect(person.cantrips[0].category).toBe('Licht');
        expect(person.liturgys[0].category).toBe('Segen');
        done();
      });

      emitPeople([basePerson({
        person_skills: [{ rule_id: 'skill1', value: 8 }],
        person_spells: [{ rule_id: 'spell1', value: 12 }],
        person_feats: [{ rule_id: 'feat1', level: null, details: null }],
        person_cantrips: [{ rule_id: 'cantrip1', value: 0 }],
        person_liturgies: [{ rule_id: 'liturgy1', value: 5 }],
      })]);
    });

    it('should resolve spells with attribute mappings', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].spells.length).toBe(1);
        expect(people[0].spells[0].name).toBe('Fireball');
        expect(people[0].spells[0].value).toBe(12);
        done();
      });

      emitPeople([basePerson({
        person_spells: [{ rule_id: 'spell1', value: 12 }],
      })]);
    });

    it('should resolve feats from junction table', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].feats.length).toBe(1);
        expect(people[0].feats[0].name).toBe('Combat Reflexes');
        done();
      });

      emitPeople([basePerson({
        person_feats: [{ rule_id: 'feat1', level: null, details: null }],
      })]);
    });

    it('should resolve cantrips from junction table', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].cantrips.length).toBe(1);
        expect(people[0].cantrips[0].name).toBe('Light');
        done();
      });

      emitPeople([basePerson({
        person_cantrips: [{ rule_id: 'cantrip1', value: 0 }],
      })]);
    });

    it('should resolve liturgies from junction table', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].liturgys.length).toBe(1);
        expect(people[0].liturgys[0].name).toBe('Blessing');
        expect(people[0].liturgys[0].value).toBe(5);
        done();
      });

      emitPeople([basePerson({
        person_liturgies: [{ rule_id: 'liturgy1', value: 5 }],
      })]);
    });

    it('should transform person_tags to tags array', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].tags).toEqual(['hero', 'mage']);
        done();
      });

      emitPeople([basePerson({
        person_tags: [{ tag: 'hero' }, { tag: 'mage' }],
      })]);
    });

    it('should transform person_attributes', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].attributes.length).toBe(1);
        expect(people[0].attributes[0]).toEqual({
          type: 'lep', current: 28, max: 30,
        });
        done();
      });

      emitPeople([basePerson({
        person_attributes: [{ type: 'lep', current: 28, max: 30 }],
      })]);
    });

    it('should resolve relationships from junction table', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        const alice = people.find(p => p.id === 'per1');
        expect(alice.relatives['partners']).toBeDefined();
        expect(alice.relatives['partners'].length).toBe(1);
        done();
      });

      emitPeople([
        basePerson({
          id: 'per1', name: 'Alice',
          person_relationships: [{ related_person_id: 'per2', relationship_type: 'partners' }],
        }),
        basePerson({ id: 'per2', name: 'Bob', person_relationships: [] }),
      ]);
    });

    it('should resolve relative names from people list', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        const alice = people.find(p => p.id === 'per1');
        expect(alice.relatives['partners'][0].name).toBe('Bob');
        expect(alice.relatives['partners'][0].owner).toBe('u2');
        done();
      });

      emitPeople([
        basePerson({
          id: 'per1', name: 'Alice',
          person_relationships: [{ related_person_id: 'per2', relationship_type: 'partners' }],
        }),
        basePerson({ id: 'per2', owner_id: 'u2', name: 'Bob', person_relationships: [] }),
      ]);
    });

    it('should resolve location from places', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].location).toBeDefined();
        expect(people[0].location.name).toBe('Gareth');
        expect(people[0].location.id).toBe('loc1');
        done();
      });

      emitPeople([basePerson({ location_id: 'loc1' })]);
    });

    it('takes the portrait from display images, not the image column', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(mockStorage.getImageURL).toHaveBeenCalledWith('images/x/a.png', 1600);
        expect(mockStorage.getImageURL).not.toHaveBeenCalledWith('old.png', jasmine.anything());
        expect(people[0].image).toBe('https://example.com/render/images/x/a.png?width=1600');
        expect(people[0].imageThumb).toBe('https://example.com/render/images/x/a.png?width=400');
        expect(people[0].imageId).toBe('img1');
        expect(people[0].banner).toBe('https://example.com/render/images/x/b.png?width=400');
        expect(people[0].bannerId).toBe('img2');
        done();
      });

      mockDisplayImages.emit('person', new Map([['per1', {
        portrait: { imageId: 'img1', path: 'images/x/a.png', width: 10, height: 10 },
        banner: { imageId: 'img2', path: 'images/x/b.png', width: 10, height: 10 },
      }]]));
      emitPeople([basePerson({ image: 'old.png', banner: 'old-banner.png' })]);
    });

    it('renders a person whose portrait is not visible', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].image).toBeNull();
        expect(people[0].imageId).toBeUndefined();
        expect(people[0].banner).toBeNull();
        done();
      });

      emitPeople([basePerson({ image: 'old.png', banner: 'old-banner.png' })]);
    });

    it('updates when a portrait changes without a people change', () => {
      const seen: (string | null)[] = [];
      service.getPeople().subscribe(people => {
        if (people.length) seen.push(people[0].imageId ?? null);
      });

      emitPeople([basePerson()]);
      mockDisplayImages.emit('person', new Map([['per1', {
        portrait: { imageId: 'img9', path: 'images/y/a.png', width: 1, height: 1 },
      }]]));

      expect(seen).toEqual([null, 'img9']);
    });

    it('should sort people by name', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].name).toBe('Alice');
        expect(people[1].name).toBe('Bob');
        done();
      });

      emitPeople([
        basePerson({ id: 'per2', name: 'Bob' }),
        basePerson({ id: 'per1', name: 'Alice' }),
      ]);
    });

    it('should skip rules not found in dynamic rules list', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].advantages.length).toBe(0);
        done();
      });

      emitPeople([basePerson({
        person_advantages: [{ rule_id: 'nonexistent', level: 1, details: null }],
      })]);
    });

    it('should return the same observable on subsequent calls', () => {
      const obs1 = service.getPeople();
      const obs2 = service.getPeople();
      expect(obs1).toBe(obs2);
    });
  });

  describe('birth and death', () => {
    it('should join the legacy birth texts', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].birthLegacy).toBe('9. Rondra 1011');
        expect(people[0].birth).toBeNull();
        done();
      });

      emitPeople([basePerson({ birthday_legacy: '9. Rondra', birthyear_legacy: 1011 })]);
    });

    it('should read a structured birth and death', (done) => {
      service.getPeople().subscribe(people => {
        if (people.length === 0) return;
        expect(people[0].birth).toEqual({ day: 5, precision: 'year' });
        expect(people[0].death).toEqual({ day: 9, precision: 'day' });
        expect(people[0].deathLegacy).toBe('Bald');
        expect(people[0].birthLegacy).toBeNull();
        done();
      });

      emitPeople([basePerson({
        birth_day: 5, birth_precision: 'year', death_day: 9, death_precision: 'day', deathday_legacy: 'Bald',
      })]);
    });
  });

  describe('store()', () => {
    it('should write a death as columns and clear its legacy text', async () => {
      await service.store({ death: { day: 9, precision: 'day' }, deathLegacy: 'Bald' } as any, 'per1');
      expect(mockData.store).toHaveBeenCalledWith(
        { death_day: 9, death_precision: 'day', deathday_legacy: null }, 'people', 'per1');
    });

    it('should write a birth and clear both legacy columns', async () => {
      await service.store({ birth: { day: 5, precision: 'year' } } as any, 'per1');
      expect(mockData.store).toHaveBeenCalledWith(
        { birth_day: 5, birth_precision: 'year', birthday_legacy: null, birthyear_legacy: null }, 'people', 'per1');
    });

    it('should write null columns but keep the legacy text when the date is null', async () => {
      await service.store({ birth: null, death: null, birthLegacy: 'x', deathLegacy: 'y' } as any, 'per1');
      const stored = mockData.store.calls.mostRecent().args[0];
      expect(stored).toEqual({ birth_day: null, birth_precision: null, death_day: null, death_precision: null });
    });

    it('should clear a discarded death text so the person is alive again', async () => {
      await service.store({ death: null, deathLegacy: null } as any, 'per1');
      expect(mockData.store).toHaveBeenCalledWith(
        { death_day: null, death_precision: null, deathday_legacy: null }, 'people', 'per1');
    });

    it('should delegate to DataService.store', async () => {
      await service.store({ name: 'Updated' }, 'per1');
      expect(mockData.store).toHaveBeenCalledWith({ name: 'Updated' }, 'people', 'per1');
    });

    it('should map xpSpent to xp_spent', async () => {
      await service.store({ xpSpent: 40 }, 'per1');
      expect(mockData.store).toHaveBeenCalledWith({ xp_spent: 40 }, 'people', 'per1');
    });

    it('should store a cleared xpSpent as null', async () => {
      await service.store({ xpSpent: null }, 'per1');
      expect(mockData.store).toHaveBeenCalledWith({ xp_spent: null }, 'people', 'per1');
    });
  });

  describe('getPersonById()', () => {
    it('should return a specific person by id', (done) => {
      service.getPersonById('per2').subscribe(person => {
        if (!person) return;
        expect(person.id).toBe('per2');
        expect(person.name).toBe('Bob');
        done();
      });

      emitPeople([
        basePerson({ id: 'per1', name: 'Alice' }),
        basePerson({ id: 'per2', name: 'Bob' }),
      ]);
    });
  });

  it('changeAttribute() writes only the changed field and reports a refused change', async () => {
    const api = TestBed.inject(ApiService) as any;
    const query = createMockQueryBuilder({ data: [{ type: 'lep' }] });
    api.from.and.returnValue(query);
    expect(await service.changeAttribute('per1', 'lep', { max: 35 })).toBeTrue();
    expect(query.update).toHaveBeenCalledOnceWith({ max: 35 });
    api.from.and.returnValue(createMockQueryBuilder({ data: [] }));
    expect(await service.changeAttribute('per1', 'lep', { max: 35 })).toBeFalse();
  });

  describe('updateAttribute()', () => {
    it('should upsert person attribute', async () => {
      const result = await service.updateAttribute('per1', { type: 'lep', current: 25, max: 30 });
      expect(mockApi.from).toHaveBeenCalledWith('person_attributes');
      expect(result).toBe(true);
    });
  });

  describe('updateAttacks()', () => {
    it('updateAttacks keeps the other combat stats', async () => {
      const attacks = [{ id: 'a', name: 'Dreizack', at: 21, pa: 16, tp: '1W6+7' }];
      const result = await service.updateAttacks('per1', { gs: '7', attacks: [] }, attacks);
      expect(mockApi.from).toHaveBeenCalledWith('people');
      expect(mockApi._queryBuilder.update).toHaveBeenCalledWith({ combat_stats: { gs: '7', attacks } });
      expect(mockApi._queryBuilder.eq).toHaveBeenCalledWith('id', 'per1');
      expect(result).toBe(true);
    });

    it('updateAttacks with no attacks drops the key', async () => {
      await service.updateAttacks('per1', { gs: '7', attacks: [{ id: 'x' }] }, []);
      expect(mockApi._queryBuilder.update).toHaveBeenCalledWith({ combat_stats: { gs: '7' } });
    });

    it('reports a failed write', async () => {
      mockApi.from.and.returnValue(createMockQueryBuilder({ error: { message: 'denied' } }));
      expect(await service.updateAttacks('per1', null, [])).toBe(false);
    });
  });

  describe('deleteAttribute()', () => {
    it('should delete person attribute by type', async () => {
      const result = await service.deleteAttribute('per1', 'lep');
      expect(mockApi.from).toHaveBeenCalledWith('person_attributes');
      expect(mockApi._queryBuilder.delete).toHaveBeenCalled();
      expect(result).toBe(true);
    });
  });

  describe('storeTags()', () => {
    it('should insert only the added tags into person_tags', async () => {
      const result = await service.storeTags('per1', ['elf'], ['elf', 'mage', 'noble']);
      expect(mockApi.from).toHaveBeenCalledWith('person_tags');
      expect(mockApi._queryBuilder.upsert).toHaveBeenCalledWith(
        [{ person_id: 'per1', tag: 'mage' }, { person_id: 'per1', tag: 'noble' }],
        { onConflict: 'person_id,tag', ignoreDuplicates: true },
      );
      expect(mockApi._queryBuilder.delete).not.toHaveBeenCalled();
      expect(result).toBe(true);
    });

    it('should delete only the removed tags', async () => {
      const result = await service.storeTags('per1', ['elf', 'mage', 'noble'], ['mage']);
      expect(mockApi._queryBuilder.delete).toHaveBeenCalled();
      expect(mockApi._queryBuilder.eq).toHaveBeenCalledWith('person_id', 'per1');
      expect(mockApi._queryBuilder.in).toHaveBeenCalledWith('tag', ['elf', 'noble']);
      expect(mockApi._queryBuilder.upsert).not.toHaveBeenCalled();
      expect(result).toBe(true);
    });

    it('should not touch the database when nothing changed', async () => {
      const result = await service.storeTags('per1', ['elf'], ['elf']);
      expect(mockApi.from).not.toHaveBeenCalled();
      expect(result).toBe(true);
    });

    it('should report a failed write', async () => {
      mockApi.from.and.returnValue(createMockQueryBuilder({ error: { message: 'denied' } }));
      const result = await service.storeTags('per1', [], ['elf']);
      expect(result).toBe(false);
    });
  });
});
