import { TestBed, fakeAsync, tick } from '@angular/core/testing';

import { GALLERY_CHANGE_DELAY, GalleryService } from './gallery.service';
import { DEFAULT_FILTER } from '../models/gallery-filter';
import { ApiService } from './api.service';
import { StorageService } from './storage.service';
import { RealtimeService } from './supabase-realtime.service';
import { createMockApiService, createMockRealtimeService } from '../../testing/supabase-test-helpers';

describe('GalleryService', () => {
  let service: GalleryService;
  let api: ReturnType<typeof createMockApiService>;
  let realtime: ReturnType<typeof createMockRealtimeService>;

  beforeEach(() => {
    api = createMockApiService();
    realtime = createMockRealtimeService();
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: api },
        { provide: RealtimeService, useValue: realtime },
        {
          provide: StorageService,
          useValue: { getPublicURL: (p: string) => `pub/${p}`, getImageURL: (p: string, w: number) => `img/${p}?w=${w}` },
        },
      ],
    });
    service = TestBed.inject(GalleryService);
  });

  it('searches through search_images() and maps the rows', async () => {
    api.rpc.and.returnValue(Promise.resolve({
      data: [{
        id: 'i1', storage_path: 'images/i1/a.png', width: 300, height: 200, kind: 'scene',
        caption: 'Hafen', alt_text: null, credit: 'Selbst gemalt', in_game_day: 42, in_game_precision: 'day',
        owner_id: 'u1', created_at: '2026-01-01T00:00:00Z', shared: false,
        links: [{ entity_type: 'person', entity_id: 'p1', role: 'depicts' }],
      }],
      error: null,
    }) as any);

    const [image] = await service.search({ ...DEFAULT_FILTER, kinds: ['scene'] }, 60);

    expect(api.rpc).toHaveBeenCalledWith('search_images' as any, jasmine.objectContaining({
      p_kinds: ['scene'], p_offset: 60, p_limit: 60,
    }) as any);
    expect(image).toEqual(jasmine.objectContaining({
      id: 'i1', width: 300, height: 200, kind: 'scene', caption: 'Hafen', altText: '', credit: 'Selbst gemalt',
      date: { day: 42, precision: 'day' }, owner: 'u1', shared: false,
      url: 'pub/images/i1/a.png', thumbUrl: 'img/images/i1/a.png?w=400', largeUrl: 'img/images/i1/a.png?w=1600',
    }));
    expect(image.links).toEqual([{ imageId: 'i1', entityType: 'person', entityId: 'p1', role: 'depicts' }]);
  });

  it('throws a failed search', async () => {
    spyOn(console, 'error');
    const failure = { message: 'denied' };
    api.rpc.and.returnValue(Promise.resolve({ data: null, error: failure }) as any);
    await expectAsync(service.search(DEFAULT_FILTER, 0)).toBeRejectedWith(failure);
  });

  it('signals changes to images, links and access, but not the first read', fakeAsync(() => {
    let changes = 0;
    const sub = service.changes().subscribe(() => changes++);

    expect(realtime.watch).toHaveBeenCalledWith(
      'images', jasmine.any(Function), 'gallery-changes', ['image_links'],
      ['person', 'place', 'quest', 'note', 'enemy', 'achievement', 'historic_event'],
    );
    realtime.emitRows('gallery-changes', []);
    tick(GALLERY_CHANGE_DELAY);
    expect(changes).toBe(0);
    realtime.emitRows('gallery-changes', []);
    tick(GALLERY_CHANGE_DELAY);
    expect(changes).toBe(1);
    sub.unsubscribe();
  }));

  it('signals a burst of changes (a bulk tag) once', fakeAsync(() => {
    let changes = 0;
    const sub = service.changes().subscribe(() => changes++);
    realtime.emitRows('gallery-changes', []);
    for (let i = 0; i < 5; i++) {
      realtime.emitRows('gallery-changes', []);
      tick(50);
    }
    tick(GALLERY_CHANGE_DELAY);
    expect(changes).toBe(1);
    sub.unsubscribe();
  }));

  it('passes display_first through', async () => {
    api.rpc.and.returnValue(Promise.resolve({ data: [], error: null }) as any);
    await service.search(DEFAULT_FILTER, 0, 13, { displayFirst: true });
    expect(api.rpc).toHaveBeenCalledWith('search_images' as any, jasmine.objectContaining({ p_display_first: true, p_limit: 13 }) as any);
  });
});
