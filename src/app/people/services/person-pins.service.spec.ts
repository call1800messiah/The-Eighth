import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';

import { ApiService } from '../../core/services/api.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { createMockQueryBuilder } from '../../testing/supabase-test-helpers';
import { PersonPinsService } from './person-pins.service';

describe('PersonPinsService', () => {
  let service: PersonPinsService;
  let builder: any;
  let realtime: { watch: jasmine.Spy };

  beforeEach(() => {
    builder = createMockQueryBuilder();
    realtime = { watch: jasmine.createSpy('watch').and.returnValue(of([{ person_id: 'b' }, { person_id: 'a' }])) };
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: { from: () => builder } },
        { provide: RealtimeService, useValue: realtime },
      ],
    });
    service = TestBed.inject(PersonPinsService);
  });

  const read = () => {
    let ids: string[] | undefined;
    service.watch().subscribe(all => ids = all);
    return ids;
  };

  it('reads the pinned people in the order they were pinned', () => {
    expect(read()).toEqual(['b', 'a']);
  });

  it('reads no pins, rather than failing, when they cannot be read', () => {
    spyOn(console, 'error');
    realtime.watch.and.returnValue(throwError(() => new Error('relation "person_pins" does not exist')));
    expect(read()).toEqual([]);
  });

  it('pins, a pin already there counting as done, and unpins', async () => {
    expect(await service.toggle('a', true)).toBeTrue();
    expect(builder.upsert).toHaveBeenCalledWith({ person_id: 'a' }, { onConflict: 'user_id,person_id', ignoreDuplicates: true });
    expect(await service.toggle('a', false)).toBeTrue();
    expect(builder.delete).toHaveBeenCalled();
    expect(builder.eq).toHaveBeenCalledWith('person_id', 'a');
  });

  it('reports a refused write', async () => {
    spyOn(console, 'error');
    builder = createMockQueryBuilder({ error: { message: 'denied' } });
    expect(await service.toggle('a', true)).toBeFalse();
  });
});
