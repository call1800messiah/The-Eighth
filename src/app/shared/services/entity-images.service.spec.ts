import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, defer, firstValueFrom, throwError } from 'rxjs';
import { take, toArray } from 'rxjs/operators';

import { ENTITY_IMAGES_SHOWN, EntityImagesService } from './entity-images.service';
import { GalleryService } from '../../core/services/gallery.service';
import { PopoverService } from '../../core/services/popover.service';
import { UploadImagesComponent } from '../components/upload-images/upload-images.component';

describe('EntityImagesService', () => {
  let gallery: jasmine.SpyObj<GalleryService>;
  let changes$: Subject<void>;
  let popover: { showPopover: jasmine.Spy };
  let service: EntityImagesService;
  const image = (id: string) => ({ id }) as any;

  beforeEach(() => {
    changes$ = new Subject();
    gallery = jasmine.createSpyObj<GalleryService>('GalleryService', ['search', 'changes']);
    gallery.changes.and.returnValue(changes$ as any);
    gallery.search.and.resolveTo([]);
    popover = { showPopover: jasmine.createSpy('showPopover') };
    TestBed.configureTestingModule({
      providers: [
        { provide: GalleryService, useValue: gallery },
        { provide: PopoverService, useValue: popover },
      ],
    });
    service = TestBed.inject(EntityImagesService);
  });

  it('searches exactly this entity, display images first, one more than it shows', async () => {
    await firstValueFrom(service.watch('place', 'pl1'));
    const [filter, offset, limit, options] = gallery.search.calls.mostRecent().args;
    expect(filter.tags).toEqual([{ type: 'place', id: 'pl1' }]);
    expect(filter.children).toBeFalse();
    expect([offset, limit]).toEqual([0, ENTITY_IMAGES_SHOWN + 1]);
    expect(options).toEqual({ displayFirst: true });
  });

  it('loads all pages for the Bilder tab, keeping the display image first', async () => {
    const first = Array.from({ length: 200 }, (_, index) => image(String(index)));
    gallery.search.and.returnValues(Promise.resolve(first), Promise.resolve([image('last')]));
    const { images: all, failed } = await firstValueFrom(service.watchAll('person', 'p1'));
    expect(failed).toBeFalse();
    expect(all.length).toBe(201);
    expect(all[200].id).toBe('last');
    expect(gallery.search.calls.mostRecent().args.slice(1)).toEqual([200, 200, { displayFirst: true }]);
  });

  it('tells a failed search from an entity without images', async () => {
    gallery.search.and.rejectWith(new Error('network'));
    expect(await firstValueFrom(service.watchAll('person', 'p1'))).toEqual({ images: [], failed: true });
  });

  it('keeps the images when a later search fails, so an open one stays open', async () => {
    gallery.search.and.resolveTo([image('a')]);
    const results = firstValueFrom(service.watchAll('person', 'p1').pipe(take(2), toArray()));
    await new Promise(resolve => setTimeout(resolve)); // the first search has answered
    gallery.search.and.rejectWith(new Error('network'));
    changes$.next();
    expect((await results)[1]).toEqual({ images: [image('a')], failed: true });
  });

  it('shows twelve and says when there are more', async () => {
    gallery.search.and.resolveTo(Array.from({ length: 13 }, (_, i) => image(`i${i}`)));
    const result = await firstValueFrom(service.watch('place', 'pl1'));
    expect(result.images.length).toBe(12);
    expect(result.more).toBeTrue();
  });

  it('searches again on a change', async () => {
    const results = firstValueFrom(service.watch('place', 'pl1').pipe(take(2), toArray()));
    await Promise.resolve();
    gallery.search.and.resolveTo([image('new')]);
    changes$.next();
    expect((await results)[1].images.map(i => i.id)).toEqual(['new']);
  });

  it('shows nothing, and keeps watching, when a search fails', async () => {
    gallery.search.and.rejectWith(new Error('network'));
    const results = firstValueFrom(service.watch('place', 'pl1').pipe(take(2), toArray()));
    await Promise.resolve();
    gallery.search.and.resolveTo([image('a')]);
    changes$.next();
    const [failed, recovered] = await results;
    expect(failed).toEqual({ images: [], more: false });
    expect(recovered.images.length).toBe(1);
  });

  it('keeps watching after the change watch fails once', fakeAsync(() => {
    let calls = 0;
    gallery.changes.and.callFake(() => defer(() => ++calls === 1 ? throwError(() => new Error('network')) : changes$) as any);
    const results: { images: any[] }[] = [];
    let failed = false;
    service.watch('place', 'pl1').subscribe({ next: r => results.push(r), error: () => failed = true });
    tick(5000);
    gallery.search.and.resolveTo([image('later')]);
    changes$.next();
    tick();
    expect(failed).toBeFalse();
    expect(results.at(-1)!.images.map(i => i.id)).toEqual(['later']);
  }));

  it('links to the gallery filtered on exactly this entity', () => {
    const params = service.galleryParams('place', 'pl1');
    expect(params['tag']).toBe('place:pl1');
  });

  it('adds images of a given kind, e.g. a portrait from the picker', () => {
    service.add('person', 'p1', 'portrait');
    expect(popover.showPopover).toHaveBeenCalledWith('Bilder hinzufügen', UploadImagesComponent, {
      kind: 'portrait', tags: [{ entityType: 'person', entityId: 'p1' }],
    });
  });

  it('adds images tagged with the entity, as the kind that fits it', () => {
    service.add('place', 'pl1');
    expect(popover.showPopover).toHaveBeenCalledWith('Bilder hinzufügen', UploadImagesComponent, {
      kind: 'location', tags: [{ entityType: 'place', entityId: 'pl1' }],
    });
  });
});
