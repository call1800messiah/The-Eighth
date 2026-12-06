import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';

import { CombatService } from './combat.service';
import { ApiService } from '../../core/services/api.service';
import { PeopleService } from '../../people/services/people.service';
import { RulesService } from '../../rules/services/rules.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import {
  createMockApiService,
  createMockRealtimeService,
} from '../../testing/supabase-test-helpers';

describe('CombatService', () => {
  let service: CombatService;
  let mockApi: ReturnType<typeof createMockApiService>;
  let mockRealtime: ReturnType<typeof createMockRealtimeService>;
  let mockPeople: any;
  let people$: BehaviorSubject<any[]>;
  let rules: any;
  let mockRules: any;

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

    TestBed.configureTestingModule({
      providers: [
        CombatService,
        { provide: ApiService, useValue: mockApi },
        { provide: PeopleService, useValue: mockPeople },
        { provide: RealtimeService, useValue: mockRealtime },
        { provide: RulesService, useValue: mockRules },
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

  describe('getIdsOfPeopleInFight()', () => {
    it('should return IDs of people linked to combatants', (done) => {
      service.getIdsOfPeopleInFight().subscribe(ids => {
        expect(ids).toEqual(['p1']);
        done();
      });

      mockRealtime.emitRows('combatants', [
        { id: 'c1', person_id: 'p1', name: null, active: true, initiative: 10, combatant_attributes: [], combatant_states: [] },
        { id: 'c2', person_id: null, name: 'Goblin', active: true, initiative: 5, combatant_attributes: [], combatant_states: [] },
      ]);
    });
  });

  describe('setStates()', () => {
    it('should delete existing states and insert new ones', async () => {
      await service.setStates('c1', [{ name: 'prone', modifiers: [] }]);
      // First call deletes, second inserts
      expect(mockApi.from).toHaveBeenCalledWith('combatant_states');
    });

    it('should only delete when states array is empty', async () => {
      await service.setStates('c1', []);
      expect(mockApi.from).toHaveBeenCalledWith('combatant_states');
      expect(mockApi._queryBuilder.delete).toHaveBeenCalled();
    });
  });
});
