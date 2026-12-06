import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { firstValueFrom } from 'rxjs';
import { filter } from 'rxjs/operators';

import { EnemyService } from './enemy.service';
import { ApiService } from '../../core/services/api.service';
import { DataService } from '../../core/services/data.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { StorageService } from '../../core/services/storage.service';
import { RulesService } from '../../rules/services/rules.service';
import {
  createMockApiService,
  createMockDataService,
  createMockQueryBuilder,
  createMockRealtimeService,
  createMockStorageService,
} from '../../testing/supabase-test-helpers';
import { dsa4 } from '../../../../libs/stat-blocks/testing/dsa4';

describe('EnemyService', () => {
  let service: EnemyService;
  let api: ReturnType<typeof createMockApiService>;
  let data: ReturnType<typeof createMockDataService>;
  let realtime: ReturnType<typeof createMockRealtimeService>;

  const krieger = {
    id: 'krieger', name: 'Mholuren-Krieger', category: 'Fußvolk', parent_id: null, status: 'published',
    stats: { lep: 30, attacks: [{ id: 'biss', name: 'Biss', at: 12, tp: '1W6+2' }] },
  };
  const schamane = {
    id: 'schamane', name: 'Mholuren-Schamane', category: 'Fußvolk', parent_id: 'krieger', status: 'published',
    stats: { asp: 25, attacks: [{ id: 'biss', at: 10 }] },
  };

  function setUp(schemaRows: any[]) {
    api = createMockApiService();
    api.from.and.callFake((table: string) => createMockQueryBuilder({
      data: table === 'allowed_attributes' ? [{ short_code: 'lep' }, { short_code: 'asp' }] : schemaRows,
    }));
    data = createMockDataService();
    realtime = createMockRealtimeService();
    TestBed.configureTestingModule({
      providers: [
        EnemyService,
        { provide: ApiService, useValue: api },
        { provide: DataService, useValue: data },
        { provide: RealtimeService, useValue: realtime },
        { provide: StorageService, useValue: createMockStorageService() },
        { provide: RulesService, useValue: {
          getDynamicRules: () => of([
            { id: 'r1', name: 'Wuchtschlag', type: 'feat' },
            { id: 'r2', name: 'Balsam', type: 'spell' },
          ]),
        } },
      ],
    });
    service = TestBed.inject(EnemyService);
  }

  async function enemies() {
    const list$ = service.getEnemies();
    await service.getSchema();
    realtime.emitRows('enemies', [schamane, krieger]);
    return firstValueFrom(list$.pipe(filter((list) => list.length > 0)));
  }

  it('reads the schema of the tenant', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    expect(await service.getSchema()).toEqual(dsa4);
    expect(api.from).toHaveBeenCalledWith('rules_config');
  });

  it('reports a missing schema as null', async () => {
    setUp([{ enemy_schema: null }]);
    expect(await service.getSchema()).toBeNull();
  });

  it('reads the schema again after a failed read', async () => {
    setUp([]);
    api.from.and.returnValues(
      createMockQueryBuilder({ data: null, error: { message: 'offline' } }),
      createMockQueryBuilder({ data: [{ enemy_schema: dsa4 }] }),
    );
    spyOn(console, 'error');
    expect(await service.getSchema()).toBeNull();
    expect(await service.getSchema()).toEqual(dsa4);
  });

  it('resolves variants against their base and marks what differs', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const [base, variant] = await enemies();
    expect(base.name).toBe('Mholuren-Krieger');
    expect(base.variants.map((v) => v.id)).toEqual(['schamane']);
    expect(variant.base).toEqual({ id: 'krieger', name: 'Mholuren-Krieger' });
    expect(variant.stats).toEqual({ lep: 30, asp: 25, attacks: [{ id: 'biss', name: 'Biss', at: 10, tp: '1W6+2' }] });
    expect(variant.ownStats).toEqual(schamane.stats);
    expect(variant.differs).toEqual(['asp', 'attacks[biss].at']);
  });

  it('offers the rules of one category', async () => {
    setUp([]);
    expect(await firstValueFrom(service.getRuleChoices('feat'))).toEqual([{ id: 'r1', name: 'Wuchtschlag' }]);
  });

  it('stores name, category, base and stats', async () => {
    setUp([]);
    await service.store({ name: ' Abishai ', category: '', parentId: 'krieger', stats: { lep: 1 } });
    expect(data.store).toHaveBeenCalledWith(
      { name: 'Abishai', category: null, stats: { lep: 1 }, parent_id: 'krieger' }, 'enemies', undefined);
  });

  it('deletes a base and its variants in one call', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const [base, variant] = await enemies();
    api.rpc.and.returnValue(Promise.resolve({ data: null, error: null }));
    expect(await service.delete(base, 'delete')).toBeTrue();
    expect(api.rpc).toHaveBeenCalledWith('delete_enemy', {
      p_id: 'krieger', p_variants: [{ id: 'schamane', stats: variant.stats }], p_flatten: false,
    });
    expect(data.delete).not.toHaveBeenCalled();
  });

  it('flattens variants with their resolved stats', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const [base, variant] = await enemies();
    api.rpc.and.returnValue(Promise.resolve({ data: null, error: null }));
    await service.delete(base, 'flatten');
    expect(api.rpc).toHaveBeenCalledWith('delete_enemy', {
      p_id: 'krieger', p_variants: [{ id: 'schamane', stats: variant.stats }], p_flatten: true,
    });
  });

  it('reports a refused delete', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const [base] = await enemies();
    api.rpc.and.returnValue(Promise.resolve({ data: null, error: { code: '40001', message: 'changed' } }));
    spyOn(console, 'error');
    expect(await service.delete(base, 'delete')).toBeFalse();
  });

  it('creates an NPC from the resolved stat block in one call', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const [, variant] = await enemies();
    api.rpc.and.returnValue(Promise.resolve({ data: 'person-1', error: null }));
    expect(await service.createNpc(variant, ' Uul ')).toBe('person-1');
    expect(api.rpc).toHaveBeenCalledWith('create_person_with_stats', {
      p_name: 'Uul',
      p_combat_stats: { attacks: [{ id: 'biss', name: 'Biss', at: 10, tp: '1W6+2' }] },
      p_attributes: [{ type: 'lep', value: 30 }, { type: 'asp', value: 25 }],
      p_feat_ids: [],
      p_infos: [],
    });
  });

  it('reports a failed NPC as null', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const [base] = await enemies();
    api.rpc.and.returnValue(Promise.resolve({ data: null, error: { message: 'nope' } }));
    expect(await service.createNpc(base, 'Uul')).toBeNull();
  });
});
