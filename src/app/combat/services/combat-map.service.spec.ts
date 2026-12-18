import { TestBed } from '@angular/core/testing';
import { firstValueFrom, of } from 'rxjs';

import { CombatMapService } from './combat-map.service';
import { CombatService } from './combat.service';
import { ApiService } from '../../core/services/api.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { StorageService } from '../../core/services/storage.service';
import { ImageService } from '../../core/services/image.service';
import { createMockQueryBuilder } from '../../testing/supabase-test-helpers';
import { BLANK_MAP } from '../map/geometry';

describe('CombatMapService', () => {
  let service: CombatMapService;
  let api: any;
  let realtime: any;
  let storage: any;
  let combat: any;
  let images: any;
  let builders: Record<string, any>;
  let rows: Record<string, any[]>;

  beforeEach(() => {
    rows = {
      combat_maps: [{
        id: 'm1', image_id: 'img1',
        // Old columns, no longer read
        image: 'maps/m1/old.png', image_width: 10, image_height: 10,
        grid_enabled: false, grid_size: 99, grid_offset_x: 0, grid_offset_y: 0,
        map_image: {
          id: 'img1', storage_path: 'images/img1/combat_map-x.png', width: 2000, height: 1400,
          image_map_settings: { grid_enabled: true, grid_size: 50, grid_offset_x: 5, grid_offset_y: 7 },
        },
      }],
      combat_tokens: [{ combatant_id: 'c1', x: 125, y: 75 }],
    };
    builders = {};
    realtime = { watch: jasmine.createSpy('watch').and.callFake((table: string) => of(rows[table])) };
    api = {
      from: jasmine.createSpy('from').and.callFake((table: string) => {
        builders[table] ??= createMockQueryBuilder({ data: { id: 'm1', image_id: null } });
        return builders[table];
      }),
    };
    storage = {
      getImageURL: (path: string, width: number) => `https://example.com/render/${path}?width=${width}`,
      getPublicURL: (path: string) => `https://example.com/object/${path}`,
    };
    images = {
      upload: jasmine.createSpy('upload').and.resolveTo({ id: 'img2', width: 3000, height: 2000 }),
      delete: jasmine.createSpy('delete').and.resolveTo(),
      findDuplicate: jasmine.createSpy('findDuplicate').and.resolveTo(null),
      tagImages: jasmine.createSpy('tagImages').and.resolveTo(),
    };
    combat = { ensureActiveSession: jasmine.createSpy('ensureActiveSession').and.returnValue(Promise.resolve('s1')) };
    TestBed.configureTestingModule({
      providers: [
        CombatMapService,
        { provide: ApiService, useValue: api },
        { provide: RealtimeService, useValue: realtime },
        { provide: StorageService, useValue: storage },
        { provide: CombatService, useValue: combat },
        { provide: ImageService, useValue: images },
      ],
    });
    service = TestBed.inject(CombatMapService);
  });

  it('reads size and grid from the linked image', async () => {
    const map = await firstValueFrom(service.getMap());
    expect(map).toEqual({
      id: 'm1',
      // Rendered at its own width: WebP, but the same size
      imageUrl: 'https://example.com/render/images/img1/combat_map-x.png?width=2000',
      imageId: 'img1',
      imagePath: 'images/img1/combat_map-x.png',
      size: { width: 2000, height: 1400 },
      grid: { enabled: true, size: 50, offsetX: 5, offsetY: 7 },
    });
    const call = realtime.watch.calls.argsFor(0);
    expect(call[3]).toEqual(['combat_sessions', 'image_map_settings']);
    const query = { select: jasmine.createSpy('select'), eq: jasmine.createSpy('eq') };
    query.select.and.returnValue(query);
    call[1](query);
    expect(query.select.calls.mostRecent().args[0]).toContain('map_image:images(');
    expect(query.eq).toHaveBeenCalledWith('combat_sessions.is_active', true);
  });

  it('reads the grid settings when PostgREST returns them as a list', async () => {
    rows['combat_maps'][0].map_image.image_map_settings = [{ grid_enabled: true, grid_size: 60, grid_offset_x: 0, grid_offset_y: 0 }];
    expect((await firstValueFrom(service.getMap()))!.grid.size).toBe(60);
  });

  it('serves a map too large for the renderer as stored, instead of failing every load', async () => {
    rows['combat_maps'][0].map_image = { ...rows['combat_maps'][0].map_image, width: 6000, height: 4000 };
    const map = await firstValueFrom(service.getMap());
    expect(map!.imageUrl).toBe('https://example.com/object/images/img1/combat_map-x.png');
    expect(map!.size).toEqual({ width: 6000, height: 4000 });
  });

  it('uses the blank area and the map\'s own grid without an image', async () => {
    rows['combat_maps'] = [{
      id: 'm1', image_id: null, map_image: null, image: 'maps/m1/old.png', image_width: 10, image_height: 10,
      grid_enabled: false, grid_size: 70, grid_offset_x: 0, grid_offset_y: 0,
    }];
    const map = (await firstValueFrom(service.getMap()))!;
    expect(map.size).toEqual(BLANK_MAP);
    expect(map.imageUrl).toBeNull();
    expect(map.grid.enabled).toBeFalse();
  });

  it('is null when no map was set up', async () => {
    rows['combat_maps'] = [];
    expect(await firstValueFrom(service.getMap())).toBeNull();
  });

  it('maps token positions by combatant', async () => {
    const positions = await firstValueFrom(service.getTokenPositions());
    expect(positions.get('c1')).toEqual({ x: 125, y: 75 });
  });

  it('reads only the tokens of the running session', async () => {
    await firstValueFrom(service.getTokenPositions());
    const call = realtime.watch.calls.argsFor(0);
    expect(call[0]).toBe('combat_tokens');
    expect(call[3]).toEqual(['combat_sessions']);
    const query = { select: jasmine.createSpy('select'), eq: jasmine.createSpy('eq') };
    query.select.and.returnValue(query);
    call[1](query);
    expect(query.select.calls.mostRecent().args[0]).toContain('combatants!inner(combat_sessions!inner(is_active))');
    expect(query.eq).toHaveBeenCalledWith('combatants.combat_sessions.is_active', true);
  });

  it('stores a token position', async () => {
    expect(await service.moveToken('c1', { x: 10.04, y: 20 })).toBeTrue();
    expect(builders['combat_tokens'].upsert).toHaveBeenCalledWith(
      jasmine.objectContaining({ combatant_id: 'c1', x: 10, y: 20 }), { onConflict: 'combatant_id' });
  });

  it('creates the map row on the first grid change and clamps the cell size', async () => {
    await service.updateGrid({ size: 5000, enabled: false });
    const maps = builders['combat_maps'];
    expect(maps.upsert).toHaveBeenCalledWith({ combat_session_id: 's1' }, { onConflict: 'combat_session_id', ignoreDuplicates: true });
    expect(maps.update).toHaveBeenCalledWith(jasmine.objectContaining({ grid_size: 500, grid_enabled: false }));
  });

  it('grid edits write image_map_settings when the map has an image', async () => {
    builders['combat_maps'] = createMockQueryBuilder({ data: { id: 'm1', image_id: 'img1' } });
    await service.updateGrid({ size: 5000, offsetX: 3 });
    const settings = builders['image_map_settings'];
    expect(settings.update).toHaveBeenCalledWith({ grid_size: 500, grid_offset_x: 3 });
    expect(settings.eq).toHaveBeenCalledWith('image_id', 'img1');
    expect(builders['combat_maps'].update).not.toHaveBeenCalled();
  });

  it('does nothing without a session (players cannot create one)', async () => {
    combat.ensureActiveSession.and.returnValue(Promise.resolve(null));
    expect(await service.updateGrid({ size: 60 })).toBeFalse();
    expect(api.from).not.toHaveBeenCalled();
  });

  it('uploading a map creates a combat_map image with default grid and points the map at it', async () => {
    const file = new File(['x'], 'Karte.png', { type: 'image/png' });
    expect(await service.uploadImage(file)).toEqual({ status: 'ok', imageId: 'img2' });
    expect(images.tagImages).not.toHaveBeenCalled();
    expect(images.upload).toHaveBeenCalledWith(file, 'combat_map', { keepSize: true });
    expect(builders['image_map_settings'].upsert).toHaveBeenCalledWith(
      { image_id: 'img2' }, { onConflict: 'image_id', ignoreDuplicates: true });
    expect(builders['combat_maps'].update).toHaveBeenCalledWith(jasmine.objectContaining({ image_id: 'img2' }));
  });

  it('refuses SVG and other non-raster files', async () => {
    expect((await service.uploadImage(new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' }))).status).toBe('failed');
    expect(images.upload).not.toHaveBeenCalled();
  });

  it('uploads nothing without a fight to put the map on', async () => {
    combat.ensureActiveSession.and.resolveTo(null);
    expect((await service.uploadImage(new File(['x'], 'k.png', { type: 'image/png' }))).status).toBe('failed');
    expect(images.upload).not.toHaveBeenCalled();
  });

  it('removes the new image again when the map cannot point at it', async () => {
    spyOn(console, 'error');
    builders['combat_maps'] = createMockQueryBuilder({ data: { id: 'm1', image_id: null } });
    builders['combat_maps'].update.and.callFake(() => createMockQueryBuilder({ error: { message: 'denied' } }));
    expect((await service.uploadImage(new File(['x'], 'k.png', { type: 'image/png' }))).status).toBe('failed');
    expect(images.delete).toHaveBeenCalledWith('img2');
  });

  it('removing the map clears image_id and keeps the image', async () => {
    expect(await service.removeImage()).toBeTrue();
    expect(builders['combat_maps'].update).toHaveBeenCalledWith(jasmine.objectContaining({ image_id: null }));
    expect(images.delete).not.toHaveBeenCalled();
  });

  it('reads the map image id', async () => {
    expect((await firstValueFrom(service.getMap()))!.imageId).toBe('img1');
  });

  describe('the fight\'s place', () => {
    it('reads the running fight\'s place', async () => {
      builders['combat_sessions'] = createMockQueryBuilder({ data: { place_id: 'pl1' } });
      expect(await service.getPlaceId()).toBe('pl1');
      expect(builders['combat_sessions'].eq).toHaveBeenCalledWith('id', 's1');
    });

    it('has no place without a running fight', async () => {
      combat.ensureActiveSession.and.resolveTo(null);
      expect(await service.getPlaceId()).toBeNull();
      expect(api.from).not.toHaveBeenCalled();
    });

    it('sets and clears the running fight\'s place', async () => {
      expect(await service.setPlace('pl1')).toBeTrue();
      expect(builders['combat_sessions'].update).toHaveBeenCalledWith({ place_id: 'pl1' });
      expect(builders['combat_sessions'].eq).toHaveBeenCalledWith('id', 's1');
      await service.setPlace(null);
      expect(builders['combat_sessions'].update).toHaveBeenCalledWith({ place_id: null });
    });
  });

  it('picking a map points the fight at it and gives it a default grid if it has none', async () => {
    expect(await service.useImage('img3')).toBeTrue();
    expect(builders['image_map_settings'].upsert).toHaveBeenCalledWith(
      { image_id: 'img3' }, { onConflict: 'image_id', ignoreDuplicates: true });
    expect(builders['combat_maps'].update).toHaveBeenCalledWith(jasmine.objectContaining({ image_id: 'img3' }));
  });

  it('uploading a file that is already stored as a map picks the stored map instead of a copy', async () => {
    const file = new File(['x'], 'k.png', { type: 'image/png' });
    images.findDuplicate.and.resolveTo({ id: 'old', kind: 'combat_map' });
    expect(await service.uploadImage(file)).toEqual({ status: 'ok', imageId: 'old' });
    // Only stored maps count: the same file stored as a scene must not hide the map
    expect(images.findDuplicate).toHaveBeenCalledWith(file, 'combat_map');
    expect(images.upload).not.toHaveBeenCalled();
    expect(builders['combat_maps'].update).toHaveBeenCalledWith(jasmine.objectContaining({ image_id: 'old' }));
  });

  it('an upload with a place tags the map as a map of that place, skipping an existing tag', async () => {
    expect((await service.uploadImage(new File(['x'], 'k.png', { type: 'image/png' }), 'pl1')).status).toBe('ok');
    expect(images.tagImages).toHaveBeenCalledWith(['img2'], [{ entityType: 'place', entityId: 'pl1' }], 'map');
  });

  it('a stored map gets the place tag as well', async () => {
    images.findDuplicate.and.resolveTo({ id: 'old', kind: 'combat_map' });
    await service.uploadImage(new File(['x'], 'k.png', { type: 'image/png' }), 'pl1');
    expect(images.tagImages).toHaveBeenCalledWith(['old'], [{ entityType: 'place', entityId: 'pl1' }], 'map');
  });

  it('a failed place tag keeps the map and reports it untagged', async () => {
    images.tagImages.and.rejectWith({ message: 'place gone' });
    expect(await service.uploadImage(new File(['x'], 'k.png', { type: 'image/png' }), 'pl1'))
      .toEqual({ status: 'untagged', imageId: 'img2' });
    expect(builders['combat_maps'].update).toHaveBeenCalledWith(jasmine.objectContaining({ image_id: 'img2' }));
    expect(images.delete).not.toHaveBeenCalled();
  });

  describe('resetting the tokens', () => {
    it('deletes the tokens of the running fight\'s combatants', async () => {
      builders['combatants'] = createMockQueryBuilder({ data: [{ id: 'c1' }, { id: 'c2' }] });
      expect(await service.resetTokens()).toBeTrue();
      expect(builders['combatants'].eq).toHaveBeenCalledWith('combat_session_id', 's1');
      expect(builders['combat_tokens'].delete).toHaveBeenCalled();
      expect(builders['combat_tokens'].in).toHaveBeenCalledWith('combatant_id', ['c1', 'c2']);
    });

    it('does nothing without combatants', async () => {
      builders['combatants'] = createMockQueryBuilder({ data: [] });
      expect(await service.resetTokens()).toBeTrue();
      expect(builders['combat_tokens']).toBeUndefined();
    });

    it('does nothing without a running fight', async () => {
      combat.ensureActiveSession.and.resolveTo(null);
      expect(await service.resetTokens()).toBeTrue();
      expect(api.from).not.toHaveBeenCalled();
    });
  });
});
