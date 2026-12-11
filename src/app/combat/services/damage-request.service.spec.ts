import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';

import { DamageRequestService } from './damage-request.service';
import { ApiService } from '../../core/services/api.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { createMockQueryBuilder } from '../../testing/supabase-test-helpers';

describe('DamageRequestService', () => {
  let service: DamageRequestService;
  let api: any;
  let realtime: any;
  let builder: any;

  const lep = [{ type: 'lep', current: 10, max: 10 }];
  const combatant = (id: string, extra: any = {}) => ({ id, active: true, attributes: lep, ...extra }) as any;

  function setup(error: any = null) {
    builder = createMockQueryBuilder({ error });
    api = {
      from: jasmine.createSpy('from').and.returnValue(builder),
      rpc: jasmine.createSpy('rpc').and.resolveTo({ error: null }),
    };
    realtime = {
      watchOne: jasmine.createSpy('watchOne').and.returnValue(of(null)),
      watch: jasmine.createSpy('watch').and.returnValue(of([])),
    };
    TestBed.configureTestingModule({
      providers: [
        DamageRequestService,
        { provide: ApiService, useValue: api },
        { provide: RealtimeService, useValue: realtime },
      ],
    });
    service = TestBed.inject(DamageRequestService);
  }

  it('lists active combatants with LE, without the roller', () => {
    setup();
    const roller = combatant('c1');
    const targets = service.targetsFor(roller, [
      roller,
      combatant('c2'),
      combatant('c3', { active: false }),
      combatant('c4', { attributes: [] }),
      combatant('c5', { attributes: [{ type: 'aup', current: 1, max: 1 }] }),
    ]);
    expect(targets.map(t => t.id)).toEqual(['c2']);
  });

  it('sends the request as a pending update', async () => {
    setup();
    expect(await service.send('r1', 'c2')).toBeTrue();
    expect(api.from).toHaveBeenCalledWith('rolls');
    expect(builder.update).toHaveBeenCalledWith({ target_combatant_id: 'c2', damage_status: 'pending' });
    expect(builder.eq).toHaveBeenCalledWith('id', 'r1');
  });

  it('returns false when the update fails', async () => {
    setup({ message: 'denied' });
    spyOn(console, 'error');
    expect(await service.send('r1', 'c2')).toBeFalse();
  });

  it('watches a roll and maps it to a weapon damage roll', async () => {
    setup();
    realtime.watchOne.and.returnValue(of({
      id: 'r1', type: 'damage', name: 'Dreizack', expression: '1W6+7', total: 12, modifier: 0,
      combatant_id: 'c1', target_combatant_id: 'c2', damage_status: 'applied', damage_applied: 9,
    }));
    const roll: any = await firstValueFrom(service.watchRoll('r1'));
    expect(realtime.watchOne).toHaveBeenCalledWith('rolls', 'r1');
    expect(roll.damageStatus).toBe('applied');
    expect(roll.damageApplied).toBe(9);
  });

  it('emits null when the roll is gone', async () => {
    setup();
    expect(await firstValueFrom(service.watchRoll('r1'))).toBeNull();
  });

  it('watches pending requests oldest first and maps them', async () => {
    setup();
    realtime.watch.and.returnValue(of([{
      id: 'r1', type: 'damage', name: 'Dreizack', expression: '1W6+7', total: 12, modifier: 0,
      combatant_id: 'c1', target_combatant_id: 'c2', damage_status: 'pending', damage_applied: null,
    }]));
    const rolls: any[] = await firstValueFrom(service.watchPending());
    expect(realtime.watch).toHaveBeenCalledWith('rolls', jasmine.any(Function), 'pending-damage', ['rolls']);
    const q: any = { select: jasmine.createSpy().and.callFake(() => q), eq: jasmine.createSpy().and.callFake(() => q),
      order: jasmine.createSpy().and.callFake(() => q) };
    realtime.watch.calls.mostRecent().args[1](q);
    expect(q.eq).toHaveBeenCalledWith('damage_status', 'pending');
    expect(q.order).toHaveBeenCalledWith('created_at');
    expect(rolls[0].damageStatus).toBe('pending');
    expect(rolls[0].targetCombatantId).toBe('c2');
  });

  it('applies damage through apply_damage and returns null on success', async () => {
    setup();
    expect(await service.apply('r1', 9)).toBeNull();
    expect(api.rpc).toHaveBeenCalledWith('apply_damage', { p_roll_id: 'r1', p_damage: 9 });
  });

  it('returns the error message when apply_damage fails', async () => {
    setup();
    spyOn(console, 'error');
    api.rpc.and.resolveTo({ error: { message: 'Already handled' } });
    expect(await service.apply('r1', 9)).toBe('Already handled');
  });

  it('rejects a request only while it is pending', async () => {
    setup();
    builder = createMockQueryBuilder({ data: [{ id: 'r1' }] });
    api.from.and.returnValue(builder);
    expect(await service.reject('r1')).toBeTrue();
    expect(builder.update).toHaveBeenCalledWith({ damage_status: 'rejected' });
    expect(builder.eq).toHaveBeenCalledWith('id', 'r1');
    expect(builder.eq).toHaveBeenCalledWith('damage_status', 'pending');
    expect(builder.select).toHaveBeenCalledWith('id');
  });

  it('returns false when no pending row was changed', async () => {
    setup();
    builder = createMockQueryBuilder({ data: [] });
    api.from.and.returnValue(builder);
    expect(await service.reject('r1')).toBeFalse();
  });

  it('reports a failed reject', async () => {
    setup({ message: 'denied' });
    spyOn(console, 'error');
    expect(await service.reject('r1')).toBeFalse();
  });
});
