import { TestBed } from '@angular/core/testing';
import { BehaviorSubject, Subject, firstValueFrom, of } from 'rxjs';
import { filter } from 'rxjs/operators';

import { EnemyService } from './enemy.service';
import type { Enemy } from '../models/enemy';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { DataService } from '../../core/services/data.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { StorageService } from '../../core/services/storage.service';
import { DisplayImageService } from '../../core/services/display-image.service';
import { RulesService } from '../../rules/services/rules.service';
import {
  createMockApiService,
  createMockDataService,
  createMockDisplayImageService,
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
  let displayImages: ReturnType<typeof createMockDisplayImageService>;
  let user$: BehaviorSubject<{ id: string; isGM: boolean } | null>;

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
    displayImages = createMockDisplayImageService();
    user$ = new BehaviorSubject({ id: 'gm', isGM: true });
    TestBed.configureTestingModule({
      providers: [
        EnemyService,
        { provide: ApiService, useValue: api },
        { provide: AuthService, useValue: { user$ } },
        { provide: DataService, useValue: data },
        { provide: RealtimeService, useValue: realtime },
        { provide: StorageService, useValue: createMockStorageService() },
        { provide: DisplayImageService, useValue: displayImages },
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
    const result = firstValueFrom(service.getEnemies().pipe(filter(list => list.length > 0)));
    realtime.emitRows('enemies', [schamane, krieger]);
    return result;
  }

  it('takes the cover from display images, not the image column', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    displayImages.emit('enemy', new Map([['krieger', {
      cover: { imageId: 'img1', path: 'images/x/k.png', width: 10, height: 10 },
    }]]));
    const result = firstValueFrom(service.getEnemies().pipe(filter(l => l.length > 0)));
    realtime.emitRows('enemies', [{ ...krieger, image: 'old.png' }]);
    const enemy = (await result).find(e => e.id === 'krieger')!;
    expect(enemy.image).toBe('https://example.com/render/images/x/k.png?width=1600');
    expect(enemy.imageId).toBe('img1');
  });

  it('reads the types shared with a player from the view, sorted by name', async () => {
    setUp([]);
    const result = firstValueFrom(service.getRevealedEnemies());
    expect(realtime.watch).toHaveBeenCalledOnceWith('revealed_enemies', undefined, 'revealed-enemies', undefined, ['image']);
    realtime.emitRows('revealed-enemies', [
      { id: '2', name: 'Riffhai', category: null, image_path: null },
      { id: '1', name: 'Krakonier', category: 'Kulturschaffende', image_path: 'images/x/k.png' },
    ]);
    expect(await result).toEqual([
      { id: '1', name: 'Krakonier', category: 'Kulturschaffende', image: 'https://example.com/render/images/x/k.png?width=1600' },
      { id: '2', name: 'Riffhai', category: null, image: null },
    ]);
  });

  it('renders an enemy without a cover', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const result = firstValueFrom(service.getEnemies().pipe(filter(l => l.length > 0)));
    realtime.emitRows('enemies', [{ ...krieger, image: 'old.png' }]);
    const enemy = (await result).find(e => e.id === 'krieger')!;
    expect(enemy.image).toBeNull();
    expect(enemy.imageId).toBeUndefined();
  });

  it('clears rows on logout and role loss and refetches only for a GM', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const list$ = service.getEnemies();
    const emissions: string[][] = [];
    const sub = list$.subscribe(list => emissions.push(list.map(enemy => enemy.id)));
    realtime.emitRows('enemies', [krieger]);
    await service.getSchema();
    expect(emissions.at(-1)).toEqual(['krieger']);

    user$.next(null);
    expect(emissions.at(-1)).toEqual([]);
    user$.next({ id: 'player', isGM: false });
    expect(await firstValueFrom(list$)).toEqual([]);
    expect(realtime.watch).toHaveBeenCalledTimes(1);

    user$.next({ id: 'player', isGM: true });
    realtime.emitRows('enemies', [schamane]);
    await service.getSchema();
    expect(emissions.at(-1)).toEqual(['schamane']);
    user$.next({ id: 'player', isGM: false });
    realtime.emitRows('enemies', [krieger]);
    expect(emissions.at(-1)).toEqual([]);
    expect(realtime.watch).toHaveBeenCalledTimes(2);
    sub.unsubscribe();
  });

  it('discards late results from the previous GM when switching directly between accounts', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const previous = new Subject<any[]>();
    const current = new Subject<any[]>();
    realtime.watch.and.returnValues(previous, current);
    const emissions: string[][] = [];
    const sub = service.getEnemies().subscribe(list => emissions.push(list.map(enemy => enemy.id)));
    previous.next([krieger]);
    await service.getSchema();
    user$.next({ id: 'gm', isGM: true });
    expect(realtime.watch).toHaveBeenCalledTimes(1);
    user$.next({ id: 'next-gm', isGM: true });
    expect(previous.observed).toBeFalse();
    previous.next([krieger]);
    current.next([schamane]);
    await service.getSchema();
    expect(emissions).toEqual([[], ['krieger'], [], ['schamane']]);
    sub.unsubscribe();
    expect(current.observed).toBeFalse();
  });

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

  it('resolves variants for an existing subscriber when the schema lookup recovers', async () => {
    setUp([]);
    api.from.and.returnValues(
      createMockQueryBuilder({ data: null, error: { message: 'offline' } }),
      createMockQueryBuilder({ data: [{ enemy_schema: dsa4 }] }),
    );
    spyOn(console, 'error');
    let rows: Enemy[] = [];
    const sub = service.getEnemies().subscribe(list => rows = list);
    realtime.emitRows('enemies', [schamane, krieger]);
    expect(await service.getSchema()).toBeNull();
    expect(rows).toEqual([]);

    expect(await service.getSchema()).toEqual(dsa4);
    const [, variant] = rows;
    expect(variant.stats['attacks']).toEqual([{ id: 'biss', name: 'Biss', at: 10, tp: '1W6+2' }]);
    expect(realtime.watch).toHaveBeenCalledTimes(1);
    sub.unsubscribe();
  });

  it('resolves variants against their base and marks what differs', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const [base, variant] = await enemies();
    expect(base.name).toBe('Mholuren-Krieger');
    expect(base.variants.map((v) => v.id)).toEqual(['schamane']);
    expect(variant.base).toEqual({ id: 'krieger', name: 'Mholuren-Krieger', stats: krieger.stats });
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

  it('shows a saved change before the re-fetch and tells the players', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    let list: Enemy[] = [];
    const sub = service.getEnemies().subscribe(rows => list = rows);
    realtime.emitRows('enemies', [schamane, krieger]);
    await service.getSchema();
    data.store.and.resolveTo({ success: true, id: 'krieger' });
    await service.store({ name: 'Krieger', category: 'Fußvolk', stats: { ...krieger.stats, lep: 40 } }, 'krieger');
    expect(list.find(enemy => enemy.id === 'krieger')!.stats['lep']).toBe(40);
    expect(list.find(enemy => enemy.id === 'schamane')!.stats['lep']).toBe(40);
    expect(realtime.broadcastAccessChange).toHaveBeenCalledOnceWith('enemy');

    data.store.and.resolveTo({ success: false });
    await service.store({ name: 'Krieger', category: null, stats: { lep: 1 } }, 'krieger');
    expect(list.find(enemy => enemy.id === 'krieger')!.stats['lep']).toBe(40);
    expect(realtime.broadcastAccessChange).toHaveBeenCalledTimes(1);
    sub.unsubscribe();
  });

  it('deletes a base and its variants in one call', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const [base, variant] = await enemies();
    api.rpc.and.returnValue(Promise.resolve({ data: null, error: null }));
    expect(await service.delete(base, 'delete')).toBeTrue();
    expect(api.rpc).toHaveBeenCalledWith('delete_enemy', {
      p_id: 'krieger', p_variants: [{ id: 'schamane' }], p_flatten: false,
    });
    expect(data.delete).not.toHaveBeenCalled();
    expect(realtime.broadcastAccessChange).toHaveBeenCalledWith('enemy');
  });

  it('flattens variants with their resolved stats', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const [base, variant] = await enemies();
    api.rpc.and.returnValue(Promise.resolve({ data: null, error: null }));
    await service.delete(base, 'flatten');
    expect(api.rpc).toHaveBeenCalledWith('delete_enemy', {
      p_id: 'krieger', p_base_stats: krieger.stats, p_flatten: true,
      p_variants: [{ id: 'schamane', own_stats: schamane.stats, stats: variant.stats }],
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
      p_feat_refs: [],
      p_rule_names: [],
      p_infos: [],
    });
  });

  it('reports a failed NPC as null', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const [base] = await enemies();
    api.rpc.and.returnValue(Promise.resolve({ data: null, error: { message: 'nope' } }));
    expect(await service.createNpc(base, 'Uul')).toBeNull();
  });

  it('stops NPC creation when the attribute lookup fails and can retry', async () => {
    setUp([{ enemy_schema: dsa4 }]);
    const [base] = await enemies();
    api.from.and.returnValue(createMockQueryBuilder({ data: null, error: { message: 'offline' } }));
    spyOn(console, 'error');
    expect(await service.npcSplit(base)).toBeNull();
    expect(await service.createNpc(base, 'Uul')).toBeNull();
    expect(api.rpc).not.toHaveBeenCalled();

    api.from.and.returnValue(createMockQueryBuilder({ data: [{ short_code: 'lep' }] }));
    api.rpc.and.returnValue(Promise.resolve({ data: 'person-1', error: null }));
    expect(await service.createNpc(base, 'Uul')).toBe('person-1');
    expect(api.rpc).toHaveBeenCalledWith('create_person_with_stats', jasmine.objectContaining({
      p_attributes: [{ type: 'lep', value: 30 }],
    }));
  });
});
