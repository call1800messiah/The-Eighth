import { TestBed } from '@angular/core/testing';

import { ApiService } from './api.service';
import { ImageService } from './image.service';
import { StorageService } from './storage.service';
import { RealtimeService } from './supabase-realtime.service';
import { createMockApiService, createMockRealtimeService } from '../../testing/supabase-test-helpers';

describe('ImageService', () => {
  let service: ImageService;
  let api: ReturnType<typeof createMockApiService>;
  let storage: any;
  let qb: any;
  let realtime: ReturnType<typeof createMockRealtimeService>;

  const row = {
    id: 'img-1', storage_path: 'images/img-1/scene-abc.png', width: 10, height: 20,
    kind: 'scene', caption: 'Cap', owner_id: 'u1',
  };

  function setResult(result: { data?: any; error?: any }) {
    qb.then.and.callFake((resolve: any) =>
      Promise.resolve({ data: result.data ?? null, error: result.error ?? null }).then(resolve));
  }

  beforeEach(() => {
    api = createMockApiService();
    qb = api._queryBuilder;
    realtime = createMockRealtimeService();
    storage = {
      fitForRendering: jasmine.createSpy('fitForRendering').and.callFake((f: File) => Promise.resolve(f)),
      uploadTo: jasmine.createSpy('uploadTo').and.returnValue(Promise.resolve()),
      removePath: jasmine.createSpy('removePath').and.returnValue(Promise.resolve()),
      getPublicURL: (p: string) => `pub/${p}`,
      getImageURL: (p: string, w: number) => `img/${p}?w=${w}`,
    };
    TestBed.configureTestingModule({
      providers: [
        { provide: ApiService, useValue: api },
        { provide: StorageService, useValue: storage },
        { provide: RealtimeService, useValue: realtime },
      ],
    });
    service = TestBed.inject(ImageService);
  });

  function png() {
    return new File([new Uint8Array([1, 2, 3])], 'Mein Bild.png', { type: 'image/png' });
  }

  it('upload inserts the row with width, height, mime, bytes and sha256 and stores the path', async () => {
    setResult({ data: row });
    const record = await service.upload(png(), 'scene', { caption: 'Cap' });

    const inserted = qb.insert.calls.mostRecent().args[0];
    expect(api.from).toHaveBeenCalledWith('images');
    expect(inserted.mime).toBe('image/png');
    expect(inserted.bytes).toBe(3);
    expect(inserted.sha256).toMatch(/^[0-9a-f]{64}$/);
    expect('width' in inserted && 'height' in inserted).toBeTrue();
    expect(inserted.kind).toBe('scene');
    expect(inserted.caption).toBe('Cap');
    expect(inserted.storage_path).toMatch(new RegExp(`^images/${inserted.id}/scene-[^/]+\\.png$`));
    expect(inserted.storage_path).not.toContain('Mein');
    expect(storage.uploadTo).toHaveBeenCalledWith(inserted.storage_path, jasmine.any(File));
    expect(record.id).toBe('img-1');
    expect(record.url).toBe('pub/images/img-1/scene-abc.png');
    expect(record.thumbUrl).toBe('img/images/img-1/scene-abc.png?w=400');
    expect(record.owner).toBe('u1');
  });

  it('rejects anything but raster images before touching the database', async () => {
    const svg = new File(['<svg/>'], 'a.svg', { type: 'image/svg+xml' });
    await expectAsync(service.upload(svg, 'scene')).toBeRejectedWithError('Nur PNG, JPEG, GIF oder WebP.');
    expect(api.from).not.toHaveBeenCalled();
  });

  it('rolls back the row when the upload fails', async () => {
    setResult({ data: row });
    const failure = new Error('boom');
    storage.uploadTo.and.returnValue(Promise.reject(failure));

    await expectAsync(service.upload(png(), 'scene')).toBeRejectedWith(failure);

    const id = qb.insert.calls.mostRecent().args[0].id;
    expect(qb.delete).toHaveBeenCalled();
    expect(qb.eq).toHaveBeenCalledWith('id', id);
  });

  it('setDisplayImage makes one atomic rpc call', async () => {
    await service.setDisplayImage('person', 'p1', 'portrait', 'img-1');

    expect(api.rpc).toHaveBeenCalledOnceWith('set_display_image', {
      p_entity_type: 'person', p_entity_id: 'p1', p_role: 'portrait', p_image_id: 'img-1',
    });
    expect(api.from).not.toHaveBeenCalled();
  });

  it('setDisplayImage explains a hidden image already set for that role', async () => {
    api.rpc.and.returnValue(Promise.resolve({ data: null, error: { code: '23505', message: 'duplicate' } }));

    await expectAsync(service.setDisplayImage('person', 'p1', 'portrait', 'img-1')).toBeRejectedWithError(
      'Ein verborgenes Bild ist hier bereits gesetzt. Bitte die Spielleitung, es zu entfernen.');
  });

  it('setDisplayImage rethrows other errors', async () => {
    const failure = { code: '42501', message: 'denied' };
    api.rpc.and.returnValue(Promise.resolve({ data: null, error: failure }));
    await expectAsync(service.setDisplayImage('person', 'p1', 'portrait', 'img-1')).toBeRejectedWith(failure);
  });

  it('clearDisplayImage removes the link and never the image', async () => {
    await service.clearDisplayImage('place', 'pl1', 'banner');

    expect(api.from).toHaveBeenCalledWith('image_links');
    expect(api.from).not.toHaveBeenCalledWith('images');
    expect(qb.delete).toHaveBeenCalled();
    expect(qb.eq).toHaveBeenCalledWith('role', 'banner');
    expect(storage.removePath).not.toHaveBeenCalled();
  });

  it('findDuplicate queries by sha256', async () => {
    setResult({ data: [row] });
    const found = await service.findDuplicate(png());

    expect(api.from).toHaveBeenCalledWith('images');
    expect(qb.eq).toHaveBeenCalledWith('sha256', jasmine.stringMatching(/^[0-9a-f]{64}$/));
    expect(found?.id).toBe('img-1');
  });

  it('hashes the original file, not the fitted one, in findDuplicate and upload', async () => {
    const fitted = new File([new Uint8Array([9, 9, 9, 9, 9])], 'big.webp', { type: 'image/webp' });
    storage.fitForRendering.and.returnValue(Promise.resolve(fitted));
    setResult({ data: [] });
    await service.findDuplicate(png());
    const queried = qb.eq.calls.mostRecent().args[1];

    setResult({ data: row });
    await service.upload(png(), 'scene');
    const inserted = qb.insert.calls.mostRecent().args[0];

    expect(inserted.sha256).toBe(queried);
    expect(inserted.mime).toBe('image/webp');
    expect(inserted.bytes).toBe(5);
    expect(inserted.storage_path).toMatch(/\.webp$/);
  });

  it('linkMany inserts every tag in one request, and skips an empty list', async () => {
    setResult({});
    await service.linkMany('img-1', 'person', ['p1', 'p2']);
    expect(qb.insert).toHaveBeenCalledOnceWith([
      { image_id: 'img-1', entity_type: 'person', entity_id: 'p1', role: 'depicts' },
      { image_id: 'img-1', entity_type: 'person', entity_id: 'p2', role: 'depicts' },
    ]);
    await service.linkMany('img-1', 'person', []);
    expect(qb.insert).toHaveBeenCalledTimes(1);
  });

  it('unlinkMany deletes the tags of several entities in one request', async () => {
    setResult({});
    await service.unlinkMany('img-1', 'person', ['p1', 'p2'], 'depicts');
    expect(qb.delete).toHaveBeenCalledTimes(1);
    expect(qb.in).toHaveBeenCalledWith('entity_id', ['p1', 'p2']);
  });

  it('keepSize stores the file as picked, without fitting it', async () => {
    setResult({ data: row });
    const file = png();
    await service.upload(file, 'combat_map', { keepSize: true });
    expect(storage.fitForRendering).not.toHaveBeenCalled();
    expect(storage.uploadTo).toHaveBeenCalledWith(jasmine.stringMatching(/\.png$/), file);
  });

  it('findDuplicate resolves null without a match', async () => {
    setResult({ data: [] });
    expect(await service.findDuplicate(png())).toBeNull();
  });

  it('delete removes the file first, then the row', async () => {
    setResult({ data: { storage_path: 'images/img-1/x.png' } });
    await service.delete('img-1');

    expect(storage.removePath).toHaveBeenCalledWith('images/img-1/x.png');
    expect(qb.delete).toHaveBeenCalled();
  });

  it('usages reads every use through image_usages()', async () => {
    api.rpc.and.returnValue(Promise.resolve({
      data: [
        { entity_type: 'person', entity_id: 'p1', role: 'portrait' },
        { entity_type: 'combat_session', entity_id: 's1', role: 'map' },
      ],
      error: null,
    }) as any);
    expect(await service.usages('img-1')).toEqual([
      { entityType: 'person', entityId: 'p1', role: 'portrait' },
      { entityType: 'combat_session', entityId: 's1', role: 'map' },
    ]);
    expect(api.rpc).toHaveBeenCalledWith('image_usages' as any, { p_image_id: 'img-1' } as any);
  });

  it('ownerOf reads the owner of the image, null when hidden', async () => {
    setResult({ data: { owner_id: 'u1' } });
    expect(await service.ownerOf('img-1')).toBe('u1');
    expect(api.from).toHaveBeenCalledWith('images');
    expect(qb.eq).toHaveBeenCalledWith('id', 'img-1');

    setResult({ data: null });
    expect(await service.ownerOf('img-1')).toBeNull();
  });

  it('tagImages tags every image with every entity in one request, skipping existing tags', async () => {
    setResult({});
    await service.tagImages(['i1', 'i2'], [{ entityType: 'person', entityId: 'p1' }]);

    expect(api.from).toHaveBeenCalledWith('image_links');
    expect(qb.upsert).toHaveBeenCalledOnceWith([
      { image_id: 'i1', entity_type: 'person', entity_id: 'p1', role: 'depicts' },
      { image_id: 'i2', entity_type: 'person', entity_id: 'p1', role: 'depicts' },
    ], { onConflict: 'image_id,entity_type,entity_id,role', ignoreDuplicates: true });

    await service.tagImages(['i1'], []);
    expect(qb.upsert).toHaveBeenCalledTimes(1);
  });

  it('tagImages throws when the database refuses', async () => {
    spyOn(console, 'error');
    setResult({ error: { code: '42501' } });
    await expectAsync(service.tagImages(['i1'], [{ entityType: 'person', entityId: 'p1' }]))
      .toBeRejectedWith({ code: '42501' });
  });

  it('untagImages removes one tag from several images', async () => {
    setResult({});
    await service.untagImages(['i1', 'i2'], 'place', 'pl1');
    expect(qb.delete).toHaveBeenCalledTimes(1);
    expect(qb.in).toHaveBeenCalledWith('image_id', ['i1', 'i2']);
    expect(qb.eq).toHaveBeenCalledWith('entity_id', 'pl1');
    expect(qb.eq).toHaveBeenCalledWith('role', 'depicts');
  });

  it('updateMeta writes the in-game date as its two columns, and clears it', async () => {
    await service.updateMeta('img-1', { date: { day: 42, precision: 'month' } });
    expect(qb.update).toHaveBeenCalledWith({ in_game_day: 42, in_game_precision: 'month' });
    await service.updateMeta('img-1', { date: null });
    expect(qb.update).toHaveBeenCalledWith({ in_game_day: null, in_game_precision: null });
  });

  it('updateMeta writes snake_case columns', async () => {
    await service.updateMeta('img-1', { caption: 'a', altText: 'b', credit: 'c' });
    expect(qb.update).toHaveBeenCalledWith({ caption: 'a', alt_text: 'b', credit: 'c' });
    expect(qb.eq).toHaveBeenCalledWith('id', 'img-1');
  });

  describe('watchTagged()', () => {
    it('watches images tagged with the entity, refetching on link changes', () => {
      service.watchTagged('person', 'per1', 'scene').subscribe();

      expect(realtime.watch).toHaveBeenCalledWith(
        'images', jasmine.any(Function), 'tagged-person-per1-scene', ['image_links'],
      );
    });

    it('filters by the inner-joined link and the kind', () => {
      service.watchTagged('person', 'per1', 'scene').subscribe();
      const queryFn = realtime.watch.calls.mostRecent().args[1];
      const query = jasmine.createSpyObj('query', ['select', 'eq', 'order']);
      query.select.and.returnValue(query);
      query.eq.and.returnValue(query);
      query.order.and.returnValue(query);

      queryFn(query);

      expect(query.select.calls.mostRecent().args[0]).toContain('match:image_links!inner(');
      expect(query.eq).toHaveBeenCalledWith('match.entity_type', 'person');
      expect(query.eq).toHaveBeenCalledWith('match.entity_id', 'per1');
      expect(query.eq).toHaveBeenCalledWith('kind', 'scene');
    });

    it('returns scene images tagged with the person, with all their people', (done) => {
      service.watchTagged('person', 'per1', 'scene').subscribe(images => {
        expect(images.length).toBe(1);
        expect(images[0].id).toBe('img-1');
        expect(images[0].caption).toBe('Cap');
        expect(images[0].people).toEqual(['per1', 'per2']);
        done();
      });

      realtime.emitRows('tagged-person-per1-scene', [{
        ...row,
        image_links: [
          { entity_type: 'person', entity_id: 'per1', role: 'depicts' },
          { entity_type: 'person', entity_id: 'per2', role: 'depicts' },
          { entity_type: 'person', entity_id: 'per3', role: 'portrait' },
          { entity_type: 'place', entity_id: 'pl1', role: 'depicts' },
        ],
      }]);
    });
  });
});
