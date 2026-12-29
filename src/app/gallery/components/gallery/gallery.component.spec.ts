import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { BehaviorSubject, of, Subject } from 'rxjs';

import { GalleryComponent } from './gallery.component';
import { GALLERY_PAGE, GalleryService } from '../../../core/services/gallery.service';
import { TagTargetService } from '../../../core/services/tag-target.service';
import { ImageService } from '../../../core/services/image.service';
import { PopoverService } from '../../../core/services/popover.service';
import { UploadImagesComponent } from '../../../shared/components/upload-images/upload-images.component';
import { UiImageGridComponent } from '../../../shared/ui/image-grid/image-grid.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('GalleryComponent', () => {
  let fixture: ComponentFixture<GalleryComponent>;
  let component: GalleryComponent;
  let gallery: jasmine.SpyObj<GalleryService>;
  let params: BehaviorSubject<any>;
  let changes: Subject<void>;
  let router: jasmine.SpyObj<Router>;

  const image = (id: string) => ({ id, width: 300, height: 150, kind: 'scene', caption: '', altText: '', links: [], shared: true }) as any;
  const page = (from: number, n: number) => Array.from({ length: n }, (_, i) => image(`i${from + i}`));

  async function settle() {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    gallery = jasmine.createSpyObj<GalleryService>('GalleryService', ['search', 'changes']);
    changes = new Subject<void>();
    gallery.changes.and.returnValue(changes);
    gallery.search.and.callFake(async (_f, offset, limit = GALLERY_PAGE) => page(offset, Math.min(limit, 70 - offset)));
    params = new BehaviorSubject(convertToParamMap({ kind: 'scene', tag: 'person:11111111-2222-4333-8444-555555555555' }));
    router = jasmine.createSpyObj<Router>('Router', ['navigate']);

    await TestBed.configureTestingModule({
      declarations: [GalleryComponent],
      imports: [UiImageGridComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: GalleryService, useValue: gallery },
        {
          provide: ImageService,
          useValue: jasmine.createSpyObj<ImageService>('ImageService', {
            tagImages: Promise.resolve(), untagImages: Promise.resolve(),
          }),
        },
        { provide: TagTargetService, useValue: { getTargetMap: () => of(new Map()) } },
        { provide: ActivatedRoute, useValue: { queryParamMap: params } },
        { provide: Router, useValue: router },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(GalleryComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await settle();
  });

  it('searches with the filter from the URL and shows the first page', () => {
    const [filter, offset, limit = GALLERY_PAGE] = gallery.search.calls.mostRecent().args;
    expect(filter.kinds).toEqual(['scene']);
    expect(filter.tags).toEqual([{ type: 'person', id: '11111111-2222-4333-8444-555555555555' }]);
    expect([offset, limit]).toEqual([0, GALLERY_PAGE]);
    expect(fixture.nativeElement.querySelectorAll('.ui-tile').length).toBe(GALLERY_PAGE);
  });

  it('loads the next page and stops at the end', async () => {
    await component.loadMore();
    expect(gallery.search.calls.mostRecent().args[1]).toBe(GALLERY_PAGE);
    expect(component.images.length).toBe(70);
    expect(component.exhausted).toBeTrue();

    gallery.search.calls.reset();
    await component.loadMore();
    expect(gallery.search).not.toHaveBeenCalled();
  });

  it('a filter change goes into the URL', () => {
    component.setFilter({ ...component.filter, kinds: ['portrait'], untagged: true });
    expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({
      queryParams: { kind: 'portrait', tag: 'person:11111111-2222-4333-8444-555555555555', untagged: '1' },
      replaceUrl: true,
    }));
  });

  it('a new filter from the URL starts over and drops the answer to the old one', async () => {
    let answerOld!: (images: any[]) => void;
    gallery.search.and.returnValue(new Promise(resolve => answerOld = resolve));
    const stale = component.loadMore();
    gallery.search.and.resolveTo([image('new')]);
    params.next(convertToParamMap({ kind: 'portrait' }));
    await settle();
    answerOld(page(100, 60));
    await stale;

    expect(component.images.map(i => i.id)).toEqual(['new']);
    expect(component.exhausted).toBeTrue();
  });

  it('a change searches again, keeping as many images as were loaded', async () => {
    await component.loadMore();
    gallery.search.calls.reset();
    changes.next();
    await settle();
    // Page by page from the start, until the 70 loaded are there again
    expect(gallery.search.calls.allArgs().map(args => args[1])).toEqual([0, 60]);
    expect(component.images.length).toBe(70);
  });

  it('opens and closes the lightbox', () => {
    (fixture.nativeElement.querySelectorAll('.ui-tile')[3] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.openIndex).toBe(3);
    expect(fixture.nativeElement.querySelector('app-lightbox')).toBeTruthy();
    // In the app the lightbox's event closes it, which marks the view
    component.close();
    fixture.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-lightbox')).toBeNull();
  });

  it('shows an error when the search fails', async () => {
    gallery.search.and.rejectWith(new Error('down'));
    params.next(convertToParamMap({}));
    await settle();
    expect(fixture.nativeElement.textContent).toContain('Die Bilder konnten nicht geladen werden.');
  });

  describe('selecting and bulk tagging', () => {
    let images: jasmine.SpyObj<ImageService>;

    beforeEach(() => {
      images = TestBed.inject(ImageService) as jasmine.SpyObj<ImageService>;
      // The mock user (user-1) owns i0 and i2; a player may only select those
      component.images[0].owner = 'user-1';
      component.images[2].owner = 'user-1';
      component.images[0].links = [{ imageId: 'i0', entityType: 'person', entityId: 'p1', role: 'depicts' }];
      component.toggleSelecting();
    });

    it('a click selects instead of opening, and only images the viewer may edit', () => {
      component.toggle(component.images[0]);
      component.toggle(component.images[1]);
      component.toggle(component.images[2]);
      component.toggle(component.images[2]);
      expect(component.selectedIds()).toEqual(['i0']);
      expect(component.openIndex).toBeNull();
    });

    it('disables the tiles the viewer may not edit and marks the selected ones', () => {
      const tiles = () => Array.from(fixture.nativeElement.querySelectorAll('.ui-tile')) as HTMLButtonElement[];
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      expect(tiles().slice(0, 3).map(t => t.disabled)).toEqual([false, true, false]);
      tiles()[2].click();
      fixture.detectChanges();
      expect(tiles()[2].getAttribute('aria-pressed')).toBe('true');
      expect(fixture.nativeElement.querySelector('.count').textContent).toContain('1 ausgewählt');
    });

    it('opens the access for the selection, each image with its owner', () => {
      component.toggle(component.images[0]);
      component.toggle(component.images[2]);
      const ids = component.selectedIds();
      fixture.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('ui-access-popover')).toBeNull();
      fixture.nativeElement.querySelector('.share').click();
      fixture.detectChanges();
      expect(fixture.nativeElement.querySelector('ui-access-popover')).not.toBeNull();
      expect(component.selectedOwners()).toEqual({ i0: 'user-1', i2: 'user-1' });
      expect(component.selectedIds()).withContext('stable, or the popover reads again on every check').toBe(ids);
    });

    it('tags and untags the selection in one request each', async () => {
      component.toggle(component.images[0]);
      component.toggle(component.images[2]);
      await component.tagSelected({ entityType: 'place', entityId: 'pl1', name: 'Docks' });
      expect(images.tagImages).toHaveBeenCalledWith(['i0', 'i2'], [{ entityType: 'place', entityId: 'pl1' }]);

      await component.untagSelected('person:p1');
      expect(images.untagImages).toHaveBeenCalledWith(['i0', 'i2'], 'person', 'p1');
    });

    it('offers to remove the tags the selection carries', () => {
      component.toggle(component.images[0]);
      const names = new Map([['person:p1', { entityType: 'person', entityId: 'p1', name: 'Katun' } as any]]);
      expect(component.selectedTags(names).map(t => t.name)).toEqual(['Katun']);
    });

    it('says when bulk tagging fails', async () => {
      images.tagImages.and.rejectWith({ code: '42501' });
      component.toggle(component.images[0]);
      await component.tagSelected({ entityType: 'place', entityId: 'pl1', name: 'Docks' });
      expect(component.bulkError).toBe('Die Markierungen konnten nicht geändert werden.');
    });

    it('leaving selection clears it', () => {
      component.toggle(component.images[0]);
      component.toggleSelecting();
      expect(component.selected().size).toBe(0);
    });
  });

  describe('uploading', () => {
    let popover: any;

    beforeEach(() => {
      popover = TestBed.inject(PopoverService);
    });

    it('opens the upload pre-set from the filter: its one kind and its tags', () => {
      component.upload();
      expect(popover.showPopover).toHaveBeenCalledWith('Bilder hochladen', UploadImagesComponent, {
        kind: 'scene',
        tags: [{ entityType: 'person', entityId: '11111111-2222-4333-8444-555555555555' }],
        files: [],
      });
    });

    it('opens it with dropped or pasted images', () => {
      const file = new File([new Uint8Array([1])], 'a.png', { type: 'image/png' });
      const dropped = new DataTransfer();
      dropped.items.add(file);
      component.drop(new DragEvent('drop', { dataTransfer: dropped, cancelable: true }));
      expect(popover.showPopover.calls.mostRecent().args[2].files).toEqual([file]);

      const pasted = new DataTransfer();
      pasted.items.add(file);
      document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: pasted }));
      expect(popover.showPopover).toHaveBeenCalledTimes(2);
    });

    it('leaves a paste into a field, and anything while a dialog is open, alone', () => {
      const file = new File([new Uint8Array([1])], 'a.png', { type: 'image/png' });
      const input = document.createElement('input');
      document.body.appendChild(input);
      const pasted = new DataTransfer();
      pasted.items.add(file);
      input.dispatchEvent(new ClipboardEvent('paste', { clipboardData: pasted, bubbles: true }));
      input.remove();

      popover.isPopoverVisible$.next(true);
      const dropped = new DataTransfer();
      dropped.items.add(file);
      component.drop(new DragEvent('drop', { dataTransfer: dropped }));

      expect(popover.showPopover).not.toHaveBeenCalled();
    });
  });

  describe('after a change', () => {
    it('reloads page by page, so more than the server returns at once stay loaded', async () => {
      gallery.search.and.callFake(async (_f, offset, limit = GALLERY_PAGE) => page(offset, Math.max(0, Math.min(limit, 300 - offset))));
      params.next(convertToParamMap({}));
      await settle();
      for (let i = 0; i < 3; i++) {
        await component.loadMore();
      }
      expect(component.images.length).toBe(240);

      gallery.search.calls.reset();
      changes.next();
      await settle();
      await settle();

      expect(component.images.length).toBe(240);
      expect(component.exhausted).toBeFalse();
      expect(gallery.search.calls.allArgs().every(args => (args[2] ?? GALLERY_PAGE) <= GALLERY_PAGE)).toBeTrue();
    });

    it('keeps the lightbox on the same image when the order changes', async () => {
      component.open(component.images[3]);
      gallery.search.and.callFake(async (_f, offset) => offset === 0 ? [image('new'), ...page(0, 59)] : page(59, 11));
      changes.next();
      await settle();
      expect(component.openImage?.id).toBe('i3');
      expect(component.openIndex).toBe(4);
    });

    it('moves the lightbox to the neighbour when the open image is gone', async () => {
      component.open(component.images[3]);
      gallery.search.and.callFake(async (_f, offset) => offset === 0 ? page(0, 70).filter(i => i.id !== 'i3').slice(0, 60) : []);
      changes.next();
      await settle();
      expect(component.openImage?.id).toBe('i4');
    });
  });

  describe('opening an image from a link', () => {
    it('loads further pages until the image to open is there', async () => {
      gallery.search.and.callFake(async (_f, offset, limit = GALLERY_PAGE) => page(offset, Math.max(0, Math.min(limit, 150 - offset))));
      params.next(convertToParamMap({ open: 'i130' }));
      await settle();
      await settle();
      await settle();
      expect(component.openImage?.id).toBe('i130');
    });

    it('opens the image ?open= names once it is loaded', async () => {
      params.next(convertToParamMap({ kind: 'scene', open: 'i5' }));
      await settle();
      expect(component.openIndex).toBe(5);
    });

    it('does not search again when only ?open= changes, and closing drops it from the URL', async () => {
      const filter = { kind: 'scene', tag: 'person:11111111-2222-4333-8444-555555555555' };
      gallery.search.calls.reset();
      params.next(convertToParamMap({ ...filter, open: 'i2' }));
      await settle();
      expect(gallery.search).not.toHaveBeenCalled();
      expect(component.openIndex).toBe(2);

      const route = TestBed.inject(ActivatedRoute) as any;
      route.snapshot = { queryParamMap: convertToParamMap({ ...filter, open: 'i2' }) };
      component.close();
      expect(router.navigate).toHaveBeenCalledWith([], jasmine.objectContaining({
        queryParams: { open: null }, queryParamsHandling: 'merge', replaceUrl: true,
      }));
    });
  });
});
