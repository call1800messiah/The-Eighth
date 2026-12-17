import { TestBed } from '@angular/core/testing';

import { DisplayImageService } from './display-image.service';
import { RealtimeService } from './supabase-realtime.service';
import { createMockRealtimeService } from '../../testing/supabase-test-helpers';

describe('DisplayImageService', () => {
  let service: DisplayImageService;
  let realtime: ReturnType<typeof createMockRealtimeService>;

  beforeEach(() => {
    realtime = createMockRealtimeService();
    TestBed.configureTestingModule({
      providers: [{ provide: RealtimeService, useValue: realtime }],
    });
    service = TestBed.inject(DisplayImageService);
  });

  it('groups rows by entity and role', () => {
    let result: any;
    service.watch('person').subscribe(m => (result = m));
    realtime.emitRows('display-images-person', [
      { entity_type: 'person', entity_id: 'p1', role: 'portrait', image_id: 'i1', storage_path: 'a.png', width: 10, height: 20 },
      { entity_type: 'person', entity_id: 'p1', role: 'banner', image_id: 'i2', storage_path: 'b.png', width: null, height: null },
      { entity_type: 'person', entity_id: 'p2', role: 'portrait', image_id: 'i3', storage_path: 'c.png', width: 1, height: 2 },
    ]);
    expect(result.size).toBe(2);
    expect(result.get('p1')).toEqual({
      portrait: { imageId: 'i1', path: 'a.png', width: 10, height: 20 },
      banner: { imageId: 'i2', path: 'b.png', width: null, height: null },
    });
    expect(result.get('p2').portrait.imageId).toBe('i3');
  });

  it('refetches on links of its own entity type and on sharing of that type', () => {
    service.watch('place').subscribe();
    const [table, , key, triggers, accessTypes] = realtime.watch.calls.mostRecent().args as any[];
    expect(table).toBe('entity_display_images');
    expect(key).toBe('display-images-place');
    expect(accessTypes).toEqual(['place']);
    expect(triggers.length).toBe(1);
    const { table: triggerTable, when } = triggers[0];
    expect(triggerTable).toBe('image_links');
    expect(when({ eventType: 'INSERT', new: { entity_type: 'place' }, old: {} })).toBeTrue();
    expect(when({ eventType: 'INSERT', new: { entity_type: 'person' }, old: {} })).toBeFalse();
    expect(when({ eventType: 'DELETE', new: {}, old: { id: 'l1' } })).toBeTrue();
  });
});
