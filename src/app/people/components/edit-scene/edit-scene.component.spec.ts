import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { of } from 'rxjs';

import type { TaggedImage } from '../../../core/models/image';
import { EditSceneComponent } from './edit-scene.component';
import { ImageService } from '../../../core/services/image.service';
import { PeopleService } from '../../services/people.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('EditSceneComponent', () => {
  let component: EditSceneComponent;
  let fixture: ComponentFixture<EditSceneComponent>;
  let images: jasmine.SpyObj<ImageService>;

  const scene: TaggedImage = {
    id: 'scene-1', storagePath: 'images/scene-1/scene-x.png', width: 10, height: 10, kind: 'scene',
    url: 'url', thumbUrl: 'thumb', caption: 'Alt', owner: 'user-1', people: ['p1', 'hidden'],
  };
  const image = new File(['x'], 'bild.png', { type: 'image/png' });

  function fileEvent(file: File): Event {
    return { target: { files: [file] } } as unknown as Event;
  }

  async function setup(props: any) {
    images = jasmine.createSpyObj('ImageService', ['upload', 'linkMany', 'unlinkMany', 'updateMeta', 'delete']);
    images.upload.and.resolveTo({ ...scene, id: 'new-1' });
    images.linkMany.and.resolveTo();
    images.unlinkMany.and.resolveTo();
    images.updateMeta.and.resolveTo();
    images.delete.and.resolveTo();

    await TestBed.configureTestingModule({
      declarations: [EditSceneComponent],
      imports: [FormsModule],
      providers: [
        ...createComponentTestProviders(),
        { provide: ImageService, useValue: images },
        {
          provide: PeopleService,
          useValue: { getPeople: () => of([{ id: 'p2', name: 'Zora' }, { id: 'p1', name: 'Alrik' }]) },
        },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(EditSceneComponent);
    component = fixture.componentInstance;
    component.props = props;
    spyOn(component.dismissPopover, 'emit');
    fixture.detectChanges();
  }

  describe('creating', () => {
    beforeEach(() => setup({ personId: 'p1' }));

    it('preselects the person the popover was opened from', () => {
      expect([...component.selected]).toEqual(['p1']);
    });

    it('lists people sorted by name', () => {
      const labels = Array.from(fixture.nativeElement.querySelectorAll('.people label'))
        .map((label: any) => label.textContent.trim());
      expect(labels).toEqual(['Alrik', 'Zora']);
    });

    it('cannot save without an image', () => {
      expect(component.canSave).toBeFalse();
    });

    it('rejects files that are not images', () => {
      component.fileChanged(fileEvent(new File(['x'], 'notizen.txt', { type: 'text/plain' })));

      expect(component.file).toBeNull();
      expect(component.fileInvalid).toBeTrue();
      expect(component.canSave).toBeFalse();
    });

    it('rejects SVG, which can carry script', () => {
      component.fileChanged(fileEvent(new File(['<svg/>'], 'bild.svg', { type: 'image/svg+xml' })));

      expect(component.file).toBeNull();
      expect(component.fileInvalid).toBeTrue();
    });

    it('accepts webp', () => {
      const webp = new File(['x'], 'bild.webp', { type: 'image/webp' });
      component.fileChanged(fileEvent(webp));

      expect(component.file).toBe(webp);
    });

    it('cannot save without any tagged person', () => {
      component.fileChanged(fileEvent(image));
      component.toggle('p1', false);

      expect(component.canSave).toBeFalse();
    });

    it('creating uploads a scene image and links every chosen person as depicts', async () => {
      component.fileChanged(fileEvent(image));
      component.caption = 'Am Fluss';
      component.toggle('p2', true);

      await component.save();

      expect(images.upload).toHaveBeenCalledWith(image, 'scene', { caption: 'Am Fluss' });
      expect(images.linkMany).toHaveBeenCalledOnceWith('new-1', 'person', jasmine.arrayWithExactContents(['p1', 'p2']), 'depicts');
      expect(component.dismissPopover.emit).toHaveBeenCalledWith(true);
    });

    it('removes the new image again when tagging fails', async () => {
      spyOn(console, 'error');
      images.linkMany.and.rejectWith(new Error('denied'));
      component.fileChanged(fileEvent(image));

      await component.save();

      expect(images.delete).toHaveBeenCalledWith('new-1');
      expect(component.dismissPopover.emit).not.toHaveBeenCalled();
    });

    it('stays open and can retry when saving fails', async () => {
      spyOn(console, 'error');
      images.upload.and.rejectWith(new Error('upload failed'));
      component.fileChanged(fileEvent(image));

      await component.save();

      expect(component.dismissPopover.emit).not.toHaveBeenCalled();
      expect(component.saving).toBeFalse();
      expect(component.canSave).toBeTrue();
    });
  });

  describe('editing', () => {
    beforeEach(() => setup({ image: scene }));

    it('starts from the scene caption and tags', () => {
      expect(component.caption).toBe('Alt');
      expect(component.selected.has('p1')).toBeTrue();
    });

    it('shows no file input', () => {
      expect(fixture.nativeElement.querySelector('input[type=file]')).toBeNull();
      expect(component.canSave).toBeTrue();
    });

    it('editing writes only the tags that changed', async () => {
      component.caption = 'Neu';
      component.toggle('p1', false);
      component.toggle('p2', true);

      await component.save();

      expect(images.updateMeta).toHaveBeenCalledWith('scene-1', { caption: 'Neu' });
      expect(images.unlinkMany).toHaveBeenCalledOnceWith('scene-1', 'person', ['p1'], 'depicts');
      expect(images.linkMany).toHaveBeenCalledOnceWith('scene-1', 'person', ['p2'], 'depicts');
      expect(component.dismissPopover.emit).toHaveBeenCalledWith(true);
    });

    it('keeps tags on people the editor cannot see', async () => {
      await component.save();

      expect(images.unlinkMany).toHaveBeenCalledOnceWith('scene-1', 'person', [], 'depicts');
      expect(images.linkMany).toHaveBeenCalledOnceWith('scene-1', 'person', [], 'depicts');
    });
  });
});
