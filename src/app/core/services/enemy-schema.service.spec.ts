import { TestBed } from '@angular/core/testing';

import { EnemySchemaService } from './enemy-schema.service';
import { ApiService } from './api.service';
import { DEFAULT_COMBAT_ROLL_RULES } from './combat-roll-rules';
import { createMockApiService } from '../../testing/supabase-test-helpers';

describe('EnemySchemaService', () => {
  let service: EnemySchemaService;
  let mockApi: ReturnType<typeof createMockApiService>;

  const answer = (data: any, error: any = null) =>
    mockApi._queryBuilder.then.and.callFake((resolve: any) => Promise.resolve({ data, error }).then(resolve));

  beforeEach(() => {
    mockApi = createMockApiService();
    TestBed.configureTestingModule({ providers: [{ provide: ApiService, useValue: mockApi }] });
    service = TestBed.inject(EnemySchemaService);
    spyOn(console, 'error');
  });

  describe('getCombatRollRules()', () => {
    it('returns the stored rules', async () => {
      const rules = {
        critical: { values: [1, 2], label: 'Krit', confirm: false },
        fumble: { values: [20], label: 'Patzer', confirm: true },
      };
      answer([{ enemy_schema: null, health_thresholds: null, combat_roll_rules: rules }]);
      expect(await service.getCombatRollRules()).toEqual(rules);
    });

    it('returns the default for an invalid value', async () => {
      answer([{ enemy_schema: null, health_thresholds: null, combat_roll_rules: { critical: 1 } }]);
      expect(await service.getCombatRollRules()).toEqual(DEFAULT_COMBAT_ROLL_RULES);
    });

    it('returns the default on an error and retries', async () => {
      answer(null, { message: 'x' });
      expect(await service.getCombatRollRules()).toEqual(DEFAULT_COMBAT_ROLL_RULES);
      const rules = {
        critical: { values: [1], label: 'K', confirm: true },
        fumble: { values: [20], label: 'P', confirm: true },
      };
      answer([{ enemy_schema: null, combat_roll_rules: rules }]);
      expect(await service.getCombatRollRules()).toEqual(rules);
    });
  });

  describe('getHealthThresholds()', () => {
    const thresholds = (value: any) => {
      answer([{ enemy_schema: null, health_thresholds: value }]);
      return service.getHealthThresholds();
    };

    it('keeps valid stored thresholds', async () => {
      expect(await thresholds([80, 60, 30])).toEqual([80, 60, 30]);
    });

    it('reads schema and thresholds in one query', async () => {
      answer([{ enemy_schema: { fields: [] }, health_thresholds: [80, 40, 10] }]);
      expect(await service.getHealthThresholds()).toEqual([80, 40, 10]);
      expect(await service.getSchema()).toEqual({ fields: [] } as any);
      expect(mockApi.from).toHaveBeenCalledTimes(1);
    });

    it('falls back on ascending values', async () => {
      expect(await thresholds([25, 50, 75])).toEqual([75, 50, 25]);
    });

    it('falls back on equal values', async () => {
      expect(await thresholds([75, 50, 50])).toEqual([75, 50, 25]);
    });

    it('falls back on values outside 0 to 100', async () => {
      expect(await thresholds([100, 50, 25])).toEqual([75, 50, 25]);
      expect(await thresholds([75, 50, 0])).toEqual([75, 50, 25]);
    });

    it('falls back on a malformed value', async () => {
      expect(await thresholds([80, '40', 10])).toEqual([75, 50, 25]);
      expect(await thresholds([80, 40])).toEqual([75, 50, 25]);
    });

    it('falls back on an error and retries on the next call', async () => {
      answer(null, { message: 'x' });
      expect(await service.getHealthThresholds()).toEqual([75, 50, 25]);
      answer([{ enemy_schema: null, health_thresholds: [80, 40, 10] }]);
      expect(await service.getHealthThresholds()).toEqual([80, 40, 10]);
    });
  });
});
