import { TestBed } from '@angular/core/testing';

import { ApiService } from './api.service';
import { ImageService } from './image.service';
import { StorageService } from './storage.service';
import { createMockApiService } from '../../testing/supabase-test-helpers';

describe('ImageService', () => {
  let service: ImageService;
  let api: ReturnType<typeof createMockApiService>;
  let storage: any;
  let qb: any;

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

  it('setDisplayImage replaces the previous link of that role and copies the entity\'s access', async () => {
    await service.setDisplayImage('person', 'p1', 'portrait', 'img-1');

    expect(api.from).toHaveBeenCalledWith('image_links');
    expect(qb.delete).toHaveBeenCalled();
    expect(qb.eq).toHaveBeenCalledWith('entity_id', 'p1');
    expect(qb.eq).toHaveBeenCalledWith('role', 'portrait');
    expect(qb.insert).toHaveBeenCalledWith({
      image_id: 'img-1', entity_type: 'person', entity_id: 'p1', role: 'portrait',
    });
    expect(api.rpc).toHaveBeenCalledWith('copy_entity_access_to_image', {
      p_entity_type: 'person', p_entity_id: 'p1', p_image_id: 'img-1',
    });
  });

  it('setDisplayImage explains a hidden image already set for that role', async () => {
    qb.then.and.callFake((resolve: any, reject?: any) =>
      Promise.resolve(qb.insert.calls.count() > 0
        ? { data: null, error: { code: '23505', message: 'duplicate' } }
        : { data: null, error: null }).then(resolve, reject));

    await expectAsync(service.setDisplayImage('person', 'p1', 'portrait', 'img-1')).toBeRejectedWithError(
      'Ein verborgenes Bild ist hier bereits gesetzt. Bitte die Spielleitung, es zu entfernen.');
    expect(api.rpc).not.toHaveBeenCalled();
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

  it('usages maps links', async () => {
    setResult({ data: [{ image_id: 'img-1', entity_type: 'person', entity_id: 'p1', role: 'portrait' }] });
    expect(await service.usages('img-1')).toEqual([
      { imageId: 'img-1', entityType: 'person', entityId: 'p1', role: 'portrait' },
    ]);
  });

  it('updateMeta writes snake_case columns', async () => {
    await service.updateMeta('img-1', { caption: 'a', altText: 'b', credit: 'c' });
    expect(qb.update).toHaveBeenCalledWith({ caption: 'a', alt_text: 'b', credit: 'c' });
    expect(qb.eq).toHaveBeenCalledWith('id', 'img-1');
  });
});
