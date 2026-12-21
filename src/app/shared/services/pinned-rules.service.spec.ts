import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { PinnedRulesService } from './pinned-rules.service';
import { ApiService } from '../../core/services/api.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { createMockQueryBuilder } from '../../testing/supabase-test-helpers';

describe('PinnedRulesService', () => {
  let service: PinnedRulesService;
  let api: { from: jasmine.Spy };
  let realtime: { watch: jasmine.Spy };

  beforeEach(() => {
    api = { from: jasmine.createSpy('from').and.returnValue(createMockQueryBuilder({ data: null, error: null })) };
    realtime = { watch: jasmine.createSpy('watch').and.returnValue(of([{ rule_id: 'r1' }, { rule_id: 'r2' }])) };
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: api },
        { provide: RealtimeService, useValue: realtime },
      ],
    });
    service = TestBed.inject(PinnedRulesService);
  });

  it('watches the pins of one person as a set of rule ids, one watch per person', () => {
    let pins: ReadonlySet<string> | undefined;
    service.watch('p1').subscribe(set => pins = set);
    expect([...pins!]).toEqual(['r1', 'r2']);
    const [table, queryFn, cacheKey] = realtime.watch.calls.mostRecent().args;
    expect(table).toBe('pinned_rules');
    expect(cacheKey).toBe('pinned-rules-p1');
    const query = jasmine.createSpyObj('query', ['select', 'eq']);
    query.select.and.returnValue(query);
    queryFn(query);
    expect(query.select).toHaveBeenCalledWith('rule_id');
    expect(query.eq).toHaveBeenCalledWith('person_id', 'p1');
  });

  it('pins by inserting the person and the rule, a pin already there counting as done', async () => {
    expect(await service.toggle('p1', 'r1', true)).toBeTrue();
    const builder = api.from.calls.mostRecent().returnValue;
    expect(api.from).toHaveBeenCalledWith('pinned_rules');
    expect(builder.upsert).toHaveBeenCalledWith(
      { person_id: 'p1', rule_id: 'r1' },
      { onConflict: 'user_id,person_id,rule_id', ignoreDuplicates: true },
    );
  });

  it('reads no pins, rather than failing, when they cannot be read', () => {
    spyOn(console, 'error');
    realtime.watch.and.returnValue(throwError(() => new Error('relation "pinned_rules" does not exist')));
    let pins: ReadonlySet<string> | undefined;
    let failed = false;
    service.watch('p1').subscribe({ next: set => pins = set, error: () => failed = true });
    expect(failed).toBeFalse();
    expect(pins!.size).toBe(0);
  });

  it('unpins by deleting that row', async () => {
    expect(await service.toggle('p1', 'r1', false)).toBeTrue();
    const builder = api.from.calls.mostRecent().returnValue;
    expect(builder.delete).toHaveBeenCalled();
    expect(builder.eq).toHaveBeenCalledWith('person_id', 'p1');
    expect(builder.eq).toHaveBeenCalledWith('rule_id', 'r1');
  });

  it('reports a refused write', async () => {
    spyOn(console, 'error');
    api.from.and.returnValue(createMockQueryBuilder({ data: null, error: { message: 'denied' } }));
    expect(await service.toggle('p1', 'r1', true)).toBeFalse();
  });
});
