import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';

import { CombatService } from './combat.service';
import { ApiService } from '../../core/services/api.service';
import { PeopleService } from '../../people/services/people.service';
import { RulesService } from '../../rules/services/rules.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { CombatMapService } from './combat-map.service';
import {
  createMockApiService,
  createMockRealtimeService,
} from '../../testing/supabase-test-helpers';

describe('CombatService', () => {
  const mockEmit = (rows: any[]) => mockRealtime.emitRows('combatants', rows);
  let service: CombatService;
  let mockApi: ReturnType<typeof createMockApiService>;
  let mockRealtime: ReturnType<typeof createMockRealtimeService>;
  let mockPeople: any;
  let people$: BehaviorSubject<any[]>;
  let rules: any;
  let mockRules: any;
  let map$: BehaviorSubject<any>;
  let tokens$: BehaviorSubject<Map<string, any>>;

  const mockPeopleList = [
    { id: 'p1', name: 'Alice', attributes: [{ type: 'lep', current: 30, max: 30 }] },
    { id: 'p2', name: 'Bob', attributes: [] },
  ];

  beforeEach(() => {
    mockApi = createMockApiService();
    mockRealtime = createMockRealtimeService();
    people$ = new BehaviorSubject(mockPeopleList);
    mockPeople = {
      getPeople: jasmine.createSpy('getPeople').and.returnValue(people$),
    };
    rules = {
      edition: 5,
      allowedAttributes: [{ shortCode: 'lep' }],
      states: [
        {
          name: 'Schmerz I',
          exclusive: true,
          link: 'https://example.org/schmerz',
          modifiers: [{ target: 'alle Proben', value: -1 }, { target: 'GS', value: -1 }],
        },
      ],
    };
    mockRules = {
      getRulesConfig: jasmine.createSpy('getRulesConfig').and.callFake(() => Promise.resolve(rules)),
    };

    map$ = new BehaviorSubject<any>(null);
    tokens$ = new BehaviorSubject(new Map<string, any>());
    TestBed.configureTestingModule({
      providers: [
        CombatService,
        { provide: ApiService, useValue: mockApi },
        { provide: PeopleService, useValue: mockPeople },
        { provide: RealtimeService, useValue: mockRealtime },
        { provide: RulesService, useValue: mockRules },
        { provide: CombatMapService, useValue: { getMap: () => map$, getTokenPositions: () => tokens$ } },
      ],
    });
    service = TestBed.inject(CombatService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('getCombatants()', () => {
    it('should call realtime.watch for combatants table', () => {
      service.getCombatants().subscribe();
      expect(mockRealtime.watch).toHaveBeenCalledWith(
        'combatants',
        jasmine.any(Function),
        'combatants',
        // Attributes and states are junction tables: a write to either changes
        // no `combatants` row, so each must trigger the re-fetch itself.
        ['combatant_attributes', 'combatant_states'],
      );
    });

    it('should transform combatant rows and link to people', (done) => {
      service.getCombatants().subscribe(combatants => {
        expect(combatants.length).toBe(1);
        expect(combatants[0].person).toBeDefined();
        expect(combatants[0].person.name).toBe('Alice');
        expect(combatants[0].active).toBe(true);
        expect(combatants[0].initiative).toBe(15);
        done();
      });

      mockRealtime.emitRows('combatants', [{
        id: 'c1', person_id: 'p1', name: null, active: true, initiative: 15,
        combatant_attributes: [], combatant_states: [],
      }]);
    });

    it('should transform combatant attributes', (done) => {
      service.getCombatants().subscribe(combatants => {
        expect(combatants.length).toBe(1);
        // When a person is linked, their own attributes are shown
        expect(combatants[0].attributes).toEqual([{ type: 'lep', current: 30, max: 30 }]);
        done();
      });

      mockRealtime.emitRows('combatants', [{
        id: 'c1', person_id: 'p1', name: null, active: true, initiative: 10,
        combatant_attributes: [{ type: 'lep', current: 25, max: 30 }],
        combatant_states: [],
      }]);
    });

    it('should keep a state that is not in the rules, without modifiers', (done) => {
      service.getCombatants().subscribe(combatants => {
        expect(combatants[0].states).toBeDefined();
        expect(combatants[0].states.length).toBe(1);
        expect(combatants[0].states[0].name).toBe('stunned');
        expect(combatants[0].states[0].modifiers).toEqual([]);
        done();
      });

      mockRealtime.emitRows('combatants', [{
        id: 'c1', person_id: null, name: 'Goblin', active: true, initiative: 5,
        combatant_attributes: [],
        combatant_states: [{ state: 'stunned' }],
      }]);
    });

    // Only the state's name is stored; its modifiers and link come from the
    // rules, as they did when Firestore kept the whole state object.
    it('should take the modifiers and link of a state from the rules', (done) => {
      service.getCombatants().subscribe(combatants => {
        expect(combatants[0].states).toEqual([{
          name: 'Schmerz I',
          exclusive: true,
          link: 'https://example.org/schmerz',
          modifiers: [{ target: 'alle Proben', value: -1 }, { target: 'GS', value: -1 }],
        }]);
        expect(combatants[0].states[0]).not.toBe(rules.states[0]);
        done();
      });

      mockRealtime.emitRows('combatants', [{
        id: 'c1', person_id: null, name: 'Goblin', active: true, initiative: 5,
        combatant_attributes: [],
        combatant_states: [{ state: 'Schmerz I' }],
      }]);
    });

    // rules.json only adds the state details; without it the combat view
    // must still list everyone.
    it('should still list combatants when the rules fail to load', (done) => {
      mockRules.getRulesConfig.and.returnValue(Promise.reject(new Error('404')));
      service.getCombatants().subscribe({
        next: combatants => {
          expect(combatants.map(c => c.name)).toEqual(['Goblin']);
          expect(combatants[0].states).toEqual([{ name: 'Schmerz I', modifiers: [] }]);
          done();
        },
        error: done.fail,
      });

      mockRealtime.emitRows('combatants', [{
        id: 'c1', person_id: null, name: 'Goblin', active: true, initiative: 5,
        combatant_attributes: [],
        combatant_states: [{ state: 'Schmerz I' }],
      }]);
    });

    it('should show its own attributes for a combatant without a person', (done) => {
      service.getCombatants().subscribe(combatants => {
        expect(combatants[0].attributes).toEqual([{ type: 'lep', current: 12, max: 30 }]);
        done();
      });

      mockRealtime.emitRows('combatants', [{
        id: 'c1', person_id: null, name: 'Goblin', active: true, initiative: 5,
        combatant_attributes: [{ id: 'a1', combatant_id: 'c1', type: 'lep', current: 12, max: 30 }],
        combatant_states: [],
      }]);
    });

    it('should fall back to the row\'s attributes for a person without any', (done) => {
      service.getCombatants().subscribe(combatants => {
        expect(combatants[0].attributes).toEqual([{ type: 'lep', current: 9, max: 20 }]);
        done();
      });
      mockEmit([{ id: 'c1', person_id: 'p2', active: true, initiative: 1,
        combatant_attributes: [{ type: 'lep', current: 9, max: 20 }], combatant_states: [] }]);
    });

    it('should keep the attributes of a person who has some', (done) => {
      service.getCombatants().subscribe(combatants => {
        expect(combatants[0].attributes).toEqual([{ type: 'lep', current: 30, max: 30 }]);
        done();
      });
      mockEmit([{ id: 'c1', person_id: 'p1', active: true, initiative: 1,
        combatant_attributes: [{ type: 'lep', current: 9, max: 20 }], combatant_states: [] }]);
    });

    it('should map enemy_id and stats', (done) => {
      service.getCombatants().subscribe(combatants => {
        expect(combatants[0].enemyId).toBe('e1');
        expect(combatants[0].stats).toEqual({ lep: 4 });
        done();
      });
      mockEmit([{ id: 'c1', person_id: null, name: 'Ork 1', active: true, initiative: 1,
        enemy_id: 'e1', stats: { lep: 4 }, combatant_attributes: [], combatant_states: [] }]);
    });

    it('should sort by active first, then by initiative descending', (done) => {
      service.getCombatants().subscribe(combatants => {
        expect(combatants.length).toBe(3);
        expect(combatants[0].name).toBe('Active High');
        expect(combatants[1].name).toBe('Active Low');
        expect(combatants[2].name).toBe('Inactive');
        done();
      });

      mockRealtime.emitRows('combatants', [
        { id: 'c1', person_id: null, name: 'Active Low', active: true, initiative: 5, combatant_attributes: [], combatant_states: [] },
        { id: 'c2', person_id: null, name: 'Inactive', active: false, initiative: 20, combatant_attributes: [], combatant_states: [] },
        { id: 'c3', person_id: null, name: 'Active High', active: true, initiative: 15, combatant_attributes: [], combatant_states: [] },
      ]);
    });

    it('should handle named combatants without person link', (done) => {
      service.getCombatants().subscribe(combatants => {
        expect(combatants[0].name).toBe('Goblin');
        expect(combatants[0].person).toBeUndefined();
        done();
      });

      mockRealtime.emitRows('combatants', [{
        id: 'c1', person_id: null, name: 'Goblin', active: true, initiative: 10,
        combatant_attributes: [], combatant_states: [],
      }]);
    });
  });

  describe('addEnemies()', () => {
    const enemy: any = { id: 'e1', name: 'Ork', stats: { lep: 30, aup: 28, mu: 12, rs: 2 } };

    beforeEach(() => {
      mockApi._queryBuilder.then.and.callFake((resolve: any) =>
        Promise.resolve({ data: { id: 's1' }, error: null }).then(resolve));
    });

    const args = () => mockApi.rpc.calls.mostRecent().args[1] as any;

    it('should call add_enemy_combatants with name, stats and pool attributes', async () => {
      expect(await service.addEnemies(enemy, 2, false)).toBeTrue();
      expect(mockApi.rpc.calls.mostRecent().args[0]).toBe('add_enemy_combatants');
      expect(args().p_name).toBe('Ork');
      expect(args().p_stats).toEqual(enemy.stats);
      expect(args().p_attributes).toEqual([
        { type: 'lep', current: 30, max: 30 },
        { type: 'aup', current: 28, max: 28 },
      ]);
      expect(args().p_initiatives.length).toBe(2);
    });

    it('should not roll initiative when told not to', async () => {
      await service.addEnemies({ ...enemy, stats: { ...enemy.stats, ini: '16+1W6' } }, 3, false);
      expect(args().p_initiatives).toEqual([0, 0, 0]);
    });

    it('should roll the enemy\'s INI expression', async () => {
      await service.addEnemies({ ...enemy, stats: { ...enemy.stats, ini: '16+1W6' } }, 20, true);
      for (const ini of args().p_initiatives) {
        expect(ini).toBeGreaterThanOrEqual(17);
        expect(ini).toBeLessThanOrEqual(22);
      }
    });

    it('should use 0 for a missing or invalid INI', async () => {
      await service.addEnemies({ ...enemy, stats: { ...enemy.stats, ini: 'schnell' } }, 2, true);
      expect(args().p_initiatives).toEqual([0, 0]);
    });

    it('should send no attribute rows for an enemy without pools', async () => {
      await service.addEnemies({ ...enemy, stats: { mu: 12 } }, 1, false);
      expect(args().p_attributes).toEqual([]);
    });

    it('should round pool values to integers and skip non-numeric ones', async () => {
      await service.addEnemies({ ...enemy, stats: { lep: 30.5, aup: 'abc', asp: NaN, kep: 7.4 } }, 1, false);
      expect(args().p_attributes).toEqual([
        { type: 'lep', current: 31, max: 31 },
        { type: 'kep', current: 7, max: 7 },
      ]);
    });

    it('should send no positions without a map', async () => {
      await service.addEnemies(enemy, 2, false);
      expect(args().p_positions).toBeNull();
    });

    it('should send one position per enemy with a map', async () => {
      map$.next({ id: 'm1', size: { width: 1600, height: 1000 }, grid: { enabled: true, size: 70, offsetX: 0, offsetY: 0 } });
      await service.addEnemies(enemy, 3, false);
      expect(args().p_positions.length).toBe(3);
      expect(args().p_positions[0]).toEqual({ x: jasmine.any(Number), y: jasmine.any(Number) });
    });

    it('should return false on an rpc error', async () => {
      mockApi.rpc.and.returnValue(Promise.resolve({ data: null, error: { message: 'no' } }));
      expect(await service.addEnemies(enemy, 1, false)).toBeFalse();
    });
  });

  describe('updateStats()', () => {
    it('should write the stats to the combatant', async () => {
      expect(await service.updateStats('c1', { lep: 5 })).toBeTrue();
      expect(mockApi._queryBuilder.update).toHaveBeenCalledWith({ stats: { lep: 5 } });
      expect(mockApi._queryBuilder.eq).toHaveBeenCalledWith('id', 'c1');
    });
  });

  describe('addCombatant()', () => {
    it('should not insert attributes itself for a person', async () => {
      mockApi._queryBuilder.then.and.callFake((resolve: any) =>
        Promise.resolve({ data: { id: 's1' }, error: null }).then(resolve));
      await service.addCombatant(mockPeopleList[0] as any);
      expect(mockApi.from).not.toHaveBeenCalledWith('combatant_attributes');
    });
  });

  describe('states', () => {
    it('adds one state', async () => {
      expect(await service.addState('c1', 'Schmerz I')).toBeTrue();
      expect(mockApi.from).toHaveBeenCalledWith('combatant_states');
      expect(mockApi._queryBuilder.insert).toHaveBeenCalledWith({ combatant_id: 'c1', state: 'Schmerz I' });
    });

    it('removes only that state', async () => {
      await service.removeState('c1', 'Schmerz I');
      expect(mockApi._queryBuilder.delete).toHaveBeenCalled();
      expect(mockApi._queryBuilder.eq).toHaveBeenCalledWith('combatant_id', 'c1');
      expect(mockApi._queryBuilder.eq).toHaveBeenCalledWith('state', 'Schmerz I');
    });
  });

  describe('turns', () => {
    it('reads round, turn and place of the running fight', () => {
      const seen: any[] = [];
      service.getSession().subscribe(session => seen.push(session));
      mockRealtime.emitRows('active-combat-session', []);
      mockRealtime.emitRows('active-combat-session', [{ id: 's1', round: 3, active_combatant_id: 'c2', places: { name: 'Hafen' } }]);
      expect(seen).toEqual([null, { id: 's1', round: 3, activeCombatantId: 'c2', placeName: 'Hafen' }]);
    });

    it('steps through the database functions', async () => {
      const single = mockApi._queryBuilder.single;
      single.and.resolveTo({ data: { id: 's1' }, error: null });
      expect(await service.nextTurn()).toBeTrue();
      expect(await service.previousTurn()).toBeTrue();
      expect(await service.restartTurns()).toBeTrue();
      expect(mockApi.rpc.calls.allArgs()).toEqual([
        ['next_turn', { p_session_id: 's1' }], ['previous_turn', { p_session_id: 's1' }], ['restart_turns', { p_session_id: 's1' }],
      ]);
    });

    it('sorts by initiative with whoever is down last', () => {
      let order: string[] = [];
      service.getCombatants().subscribe(list => order = list.map(c => c.id));
      return Promise.resolve().then(() => Promise.resolve()).then(() => {
        mockEmit([
          { id: 'b', active: true, initiative: 12 }, { id: 'down', active: false, initiative: 30 },
          { id: 'a', active: true, initiative: 12 }, { id: 'first', active: true, initiative: 20 },
        ]);
        expect(order).toEqual(['first', 'a', 'b', 'down']);
      });
    });
  });

  describe('changeEnergy()', () => {
    const lep = { type: 'lep', current: 30, max: 30 };

    it('writes a person\'s value on the person', async () => {
      mockPeople.updateAttribute = jasmine.createSpy().and.resolveTo(true);
      expect(await service.changeEnergy({ id: 'c1', person: { id: 'p1' }, attributes: [lep] } as any, 'lep', 20)).toBeTrue();
      expect(mockPeople.updateAttribute).toHaveBeenCalledWith('p1', { ...lep, current: 20 });
    });

    it('writes anybody else\'s on the combatant', async () => {
      await service.changeEnergy({ id: 'c1', attributes: [lep] } as any, 'lep', 20);
      expect(mockApi._queryBuilder.upsert).toHaveBeenCalledWith(
        { combatant_id: 'c1', type: 'lep', current: 20, max: 30 }, jasmine.anything());
    });
  });
});
