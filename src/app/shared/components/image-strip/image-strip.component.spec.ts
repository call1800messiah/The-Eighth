import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { Subject } from 'rxjs';

import { ImageStripComponent, STRIP_SIZE } from './image-strip.component';
import { GalleryService } from '../../../core/services/gallery.service';
import { PopoverService } from '../../../core/services/popover.service';
import { UploadImagesComponent } from '../upload-images/upload-images.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('ImageStripComponent', () => {
  let fixture: ComponentFixture<ImageStripComponent>;
  let component: ImageStripComponent;
  let gallery: jasmine.SpyObj<GalleryService>;
  let changes: Subject<void>;

  const image = (id: string, role = 'depicts', entityId = 'pl1') => ({
    id, kind: 'location', caption: '', altText: '', thumbUrl: `t/${id}`,
    links: [{ imageId: id, entityType: 'place', entityId, role }],
  }) as any;

  async function render(found: any[]) {
    gallery.search.and.resolveTo(found);
    fixture = TestBed.createComponent(ImageStripComponent);
    component = fixture.componentInstance;
    component.entityType = 'place';
    component.entityId = 'pl1';
    component.ngOnChanges();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    gallery = jasmine.createSpyObj<GalleryService>('GalleryService', ['search', 'changes']);
    changes = new Subject<void>();
    gallery.changes.and.returnValue(changes);
    await TestBed.configureTestingModule({
      declarations: [ImageStripComponent],
      providers: [...createComponentTestProviders(), { provide: GalleryService, useValue: gallery }],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  it('searches the images tagged with exactly this entity, one more than it shows', async () => {
    await render([]);
    const [filter, offset, limit] = gallery.search.calls.mostRecent().args;
    expect(filter.tags).toEqual([{ type: 'place', id: 'pl1' }]);
    expect(filter.children).toBeFalse();
    expect([offset, limit]).toEqual([0, STRIP_SIZE + 1]);
  });

  it('puts the display images first, keeping the order otherwise', async () => {
    await render([image('a'), image('cover', 'cover'), image('b')]);
    expect(component.images.map(i => i.id)).toEqual(['cover', 'a', 'b']);
  });

  it('links to the gallery filtered on the entity, and each image opens there', async () => {
    await render([image('a')]);
    expect(component.galleryParams).toEqual({ tag: 'place:pl1' });
    expect(component.openParams(component.images[0])).toEqual({ tag: 'place:pl1', open: 'a' });
    expect(fixture.nativeElement.querySelectorAll('.thumb').length).toBe(1);
  });

  it('says when there are more than it shows', async () => {
    await render(Array.from({ length: STRIP_SIZE + 1 }, (_, i) => image(`i${i}`)));
    expect(component.images.length).toBe(STRIP_SIZE);
    expect(component.more).toBeTrue();
    expect(fixture.nativeElement.textContent).toContain('Alle in der Galerie');
  });

  it('shows no thumbnails without images, only the way to add one', async () => {
    await render([]);
    expect(fixture.nativeElement.querySelector('.thumbs')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Bild hinzufügen');
  });

  it('adds images tagged with the entity, as the kind that fits it', async () => {
    await render([]);
    component.add();
    expect(TestBed.inject(PopoverService).showPopover).toHaveBeenCalledWith('Bilder hinzufügen', UploadImagesComponent, {
      kind: 'location',
      tags: [{ entityType: 'place', entityId: 'pl1' }],
    });
  });

  it('searches again on a change', async () => {
    await render([]);
    gallery.search.calls.reset();
    changes.next();
    expect(gallery.search).toHaveBeenCalledTimes(1);
  });
});
