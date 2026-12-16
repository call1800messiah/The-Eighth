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

  it('watches with image_links and images as trigger tables', () => {
    service.watch('place').subscribe();
    expect(realtime.watch).toHaveBeenCalledWith(
      'entity_display_images' as any,
      jasmine.any(Function),
      'display-images-place',
      ['image_links', 'images'],
    );
  });
});
