import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { of } from 'rxjs';

import { RulesService } from './rules.service';
import { ApiService } from '../../core/services/api.service';
import { DataService } from '../../core/services/data.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { createMockApiService, createMockDataService, createMockRealtimeService } from '../../testing/supabase-test-helpers';

describe('RulesService', () => {
  let service: RulesService;
  let mockApi: ReturnType<typeof createMockApiService>;
  let mockData: ReturnType<typeof createMockDataService>;
  let mockRealtime: ReturnType<typeof createMockRealtimeService>;
  let mockHttp: jasmine.SpyObj<HttpClient>;

  beforeEach(() => {
    mockApi = createMockApiService();
    mockData = createMockDataService();
    mockRealtime = createMockRealtimeService();
    mockHttp = jasmine.createSpyObj('HttpClient', ['get']);
    mockHttp.get.and.returnValue(of({ edition: 5, allowedAttributes: [] }));

    TestBed.configureTestingModule({
      providers: [
        RulesService,
        { provide: ApiService, useValue: mockApi },
        { provide: DataService, useValue: mockData },
        { provide: RealtimeService, useValue: mockRealtime },
        { provide: HttpClient, useValue: mockHttp },
      ],
    });
    service = TestBed.inject(RulesService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  describe('deleting', () => {
    beforeEach(() => spyOn(console, 'error'));

    it('asks the database who has a rule; an error means unknown', async () => {
      mockApi.rpc.and.resolveTo({ data: { used: true, people: 2, enemies: 0, combatants: 0 }, error: null });
      expect(await service.getUsage('r')).toEqual({ used: true, people: 2, enemies: 0, combatants: 0 });
      expect(mockApi.rpc).toHaveBeenCalledOnceWith('rule_usage', { p_rule_id: 'r' });
      mockApi.rpc.and.resolveTo({ data: null, error: { message: 'no' } });
      expect(await service.getUsage('r')).toBeNull();
    });

    it('tells a deleted rule from one in use and from a failure', async () => {
      mockApi.rpc.and.resolveTo({ data: true, error: null });
      expect(await service.delete('r')).toBe('deleted');
      expect(mockApi.rpc).toHaveBeenCalledOnceWith('delete_rule', { p_rule_id: 'r' });
      mockApi.rpc.and.resolveTo({ data: false, error: null });
      expect(await service.delete('r')).toBe('used');
      mockApi.rpc.and.resolveTo({ data: null, error: { message: 'no' } });
      expect(await service.delete('r')).toBe('failed');
    });
  });

  describe('getDynamicRules()', () => {
    it('should call realtime.watch for rules table', () => {
      service.getDynamicRules().subscribe();
      expect(mockRealtime.watch).toHaveBeenCalledWith('rules', undefined, 'rules');
    });

    it('should map category to type in transforms', (done) => {
      service.getDynamicRules().subscribe(rules => {
        if (rules.length === 0) return;
        expect(rules[0].type).toBe('advantage');
        expect(rules[0].name).toBe('Lucky');
        done();
      });

      mockRealtime.emitRows('rules', [{
        id: 'r1',
        name: 'Lucky',
        category: 'advantage',
      }]);
    });

    it('should sort rules by name', (done) => {
      service.getDynamicRules().subscribe(rules => {
        if (rules.length === 0) return;
        expect(rules[0].name).toBe('Alpha');
        expect(rules[1].name).toBe('Beta');
        done();
      });

      mockRealtime.emitRows('rules', [
        { id: 'r2', name: 'Beta', category: 'skill' },
        { id: 'r1', name: 'Alpha', category: 'feat' },
      ]);
    });

    it('should sort rules the German way', () => {
      let names: string[] = [];
      service.getDynamicRules().subscribe(rules => names = rules.map(rule => rule.name));
      mockRealtime.emitRows('rules', ['Zechen', 'Überreden', 'alchimie', 'Tanzen', 'Ackerbau']
        .map((name, i) => ({ id: `r${i}`, name, category: 'skill' })));
      expect(names).toEqual(['Ackerbau', 'alchimie', 'Tanzen', 'Überreden', 'Zechen']);
    });

    it('should spread type-specific fields out of the metadata column', (done) => {
      service.getDynamicRules().subscribe(rules => {
        if (rules.length === 0) return;
        expect((rules[0] as any).attributeOne).toBe('MU');
        expect((rules[0] as any).attributeTwo).toBe('GE');
        done();
      });

      // Type-specific fields live in the `metadata` JSONB column, not as
      // top-level columns on `rules`.
      mockRealtime.emitRows('rules', [{
        id: 'r1', name: 'Climbing', category: 'skill',
        metadata: { attributeOne: 'MU', attributeTwo: 'GE' },
      }]);
    });

    it('should use the same underlying subject on subsequent calls', () => {
      const obs1 = service.getDynamicRules();
      const obs2 = service.getDynamicRules();
      // getDynamicRules() returns .asObservable() which creates a new wrapper,
      // but the underlying data is shared (only one watch subscription)
      expect(mockRealtime.watch).toHaveBeenCalledTimes(1);
    });
  });

  describe('getRulesConfig()', () => {
    it('should load rules from JSON file', async () => {
      const rules = await service.getRulesConfig();
      expect(rules).toEqual({ edition: 5, allowedAttributes: [] } as any);
      expect(mockHttp.get).toHaveBeenCalled();
    });

    it('should cache the result after first load', async () => {
      await service.getRulesConfig();
      await service.getRulesConfig();
      expect(mockHttp.get).toHaveBeenCalledTimes(1);
    });
  });

  describe('store()', () => {
    it('should map the rule onto its columns before delegating', async () => {
      await service.store({ name: 'New Rule', type: 'skill', rules: 'Climb things' } as any, 'r1');

      // `type` becomes `category` and `rules` becomes `description`; nothing
      // goes to metadata when there are no type-specific fields.
      expect(mockData.store).toHaveBeenCalledWith(
        { name: 'New Rule', category: 'skill', description: 'Climb things' },
        'rules',
        'r1',
        { owned: false },
      );
    });

    it('should collect type-specific fields into metadata', async () => {
      await service.store({
        name: 'Fireball', type: 'spell', rules: 'Burn things',
        attributeOne: 'KL', cost: '8 AsP',
      } as any);

      expect(mockData.store).toHaveBeenCalledWith(
        {
          name: 'Fireball',
          category: 'spell',
          description: 'Burn things',
          metadata: { attributeOne: 'KL', cost: '8 AsP' },
          is_custom: true,
        },
        'rules',
        undefined,
        { owned: false },
      );
    });

    it('should create a rule as custom and without an owner', async () => {
      // rules has no owner_id column; rules entered in the app are custom
      await service.store({ name: 'Finte', type: 'feat', rules: 'Täuschen' } as any);

      expect(mockData.store).toHaveBeenCalledWith(
        { name: 'Finte', category: 'feat', description: 'Täuschen', is_custom: true },
        'rules',
        undefined,
        { owned: false },
      );
    });
  });
});
