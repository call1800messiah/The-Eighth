import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';

import { UploadImagesComponent, UploadImagesProps } from './upload-images.component';
import { ImageService } from '../../../core/services/image.service';
import { TagTargetService } from '../../../core/services/tag-target.service';

describe('UploadImagesComponent', () => {
  let fixture: ComponentFixture<UploadImagesComponent>;
  let component: UploadImagesComponent;
  let images: jasmine.SpyObj<ImageService>;
  let dismissed: boolean[];

  const png = (name = 'a.png') => new File([new Uint8Array([1, 2, 3])], name, { type: 'image/png' });

  function render(props: UploadImagesProps = {}) {
    fixture = TestBed.createComponent(UploadImagesComponent);
    component = fixture.componentInstance;
    component.props = props;
    dismissed = [];
    component.dismissPopover.subscribe(v => dismissed.push(v));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    images = jasmine.createSpyObj<ImageService>('ImageService', ['findDuplicate', 'upload', 'tagImages']);
    images.findDuplicate.and.resolveTo(null);
    images.upload.and.callFake(async (file: File) => ({ id: `new-${file.name}` }) as any);
    images.tagImages.and.resolveTo();

    await TestBed.configureTestingModule({
      declarations: [UploadImagesComponent],
      providers: [
        { provide: ImageService, useValue: images },
        { provide: TagTargetService, useValue: { getTargetMap: () => of(new Map()) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  it('starts from the kind, tags and files it is given', () => {
    render({ kind: 'location', tags: [{ entityType: 'place', entityId: 'pl1' }], files: [png()] });
    expect(component.kind).toBe('location');
    expect(component.tagKeys).toEqual(['place:pl1']);
    expect(component.waiting).toBe(1);
  });

  it('refuses anything but raster images', () => {
    render({ files: [new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' })] });
    expect(component.entries[0].status).toBe('error');
    expect(component.waiting).toBe(0);
  });

  it('uploads every file with the kind and tags it, then closes', async () => {
    render({ kind: 'scene', tags: [{ entityType: 'person', entityId: 'p1' }], files: [png('a.png'), png('b.png')] });
    await component.upload();

    expect(images.upload.calls.allArgs().map(a => [a[0].name, a[1]])).toEqual([['a.png', 'scene'], ['b.png', 'scene']]);
    expect(images.tagImages).toHaveBeenCalledWith(['new-a.png'], [{ entityType: 'person', entityId: 'p1' }]);
    expect(images.tagImages).toHaveBeenCalledWith(['new-b.png'], [{ entityType: 'person', entityId: 'p1' }]);
    expect(dismissed).toEqual([true]);
  });

  it('keeps a combat map at full size', async () => {
    render({ kind: 'combat_map', files: [png()] });
    await component.upload();
    expect(images.upload.calls.mostRecent().args[2]).toEqual({ keepSize: true });
  });

  it('tags an image that is already stored instead of uploading it again', async () => {
    images.findDuplicate.and.resolveTo({ id: 'old' } as any);
    render({ tags: [{ entityType: 'person', entityId: 'p1' }], files: [png()] });
    await component.upload();

    expect(images.upload).not.toHaveBeenCalled();
    expect(images.tagImages).toHaveBeenCalledWith(['old'], [{ entityType: 'person', entityId: 'p1' }]);
    expect(component.entries[0].status).toBe('existing');
    expect(dismissed).toEqual([true]);
  });

  it('stays open and says what failed', async () => {
    images.upload.and.callFake(async (file: File) => {
      if (file.name === 'b.png') throw new Error('Speicher voll');
      return { id: 'new-a' } as any;
    });
    render({ files: [png('a.png'), png('b.png')] });
    await component.upload();

    expect(component.entries.map(e => e.status)).toEqual(['done', 'error']);
    expect(component.entries[1].message).toBe('Speicher voll');
    expect(dismissed).toEqual([]);
  });

  it('tells an untagged upload from a failed one', async () => {
    images.tagImages.and.rejectWith({ code: '42501' });
    render({ tags: [{ entityType: 'person', entityId: 'p1' }], files: [png()] });
    await component.upload();
    expect(component.entries[0].message).toBe('Hochgeladen, aber nicht markiert.');
  });

  it('takes pasted and dropped images', () => {
    render();
    const pasted = new DataTransfer();
    pasted.items.add(png('pasted.png'));
    document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: pasted }));

    const dropped = new DataTransfer();
    dropped.items.add(png('dropped.png'));
    component.drop(new DragEvent('drop', { dataTransfer: dropped }));

    expect(component.entries.map(e => e.file.name)).toEqual(['pasted.png', 'dropped.png']);
  });

  it('adds and removes tags', () => {
    render();
    component.addTag({ entityType: 'quest', entityId: 'q1', name: 'Hauptquest' });
    expect(component.tagKeys).toEqual(['quest:q1']);
    component.removeTag('quest:q1');
    expect(component.tagKeys).toEqual([]);
  });
});
