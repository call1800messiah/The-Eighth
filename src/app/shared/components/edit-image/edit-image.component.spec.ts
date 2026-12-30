import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { EditImageComponent } from './edit-image.component';
import type { EditImageProps } from '../../models/edit-image-props';
import { ImageService } from '../../../core/services/image.service';
import { UtilService } from '../../../core/services/util.service';
import { AuthService } from '../../../core/services/auth.service';
import { PopoverService } from '../../../core/services/popover.service';
import { EditAccessComponent } from '../edit-access/edit-access.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('EditImageComponent', () => {
  let component: EditImageComponent;
  let fixture: ComponentFixture<EditImageComponent>;
  let images: jasmine.SpyObj<ImageService>;
  let dismissed: boolean[];

  const props: EditImageProps = {
    target: { entityType: 'person', entityId: 'per1', role: 'portrait', kind: 'portrait' },
    imageUrl: 'https://example.com/old.png',
    imageId: 'old',
  };
  const existing = { id: 'dup1' } as any;

  function click(label: string) {
    const button = [...fixture.nativeElement.querySelectorAll('button')]
      .find((b: HTMLButtonElement) => b.textContent.trim() === label) as HTMLButtonElement;
    expect(button).withContext(label).toBeTruthy();
    button.click();
  }

  async function settle() {
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(async () => {
    images = jasmine.createSpyObj<ImageService>('ImageService', [
      'findDuplicate', 'upload', 'setDisplayImage', 'clearDisplayImage', 'ownerOf',
    ]);
    // The mock user (user-1, a player) owns the current image
    images.ownerOf.and.resolveTo('user-1');
    images.findDuplicate.and.resolveTo(null);
    images.upload.and.resolveTo({ id: 'new1' } as any);
    images.setDisplayImage.and.resolveTo();
    images.clearDisplayImage.and.resolveTo();

    await TestBed.configureTestingModule({
      declarations: [EditImageComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: ImageService, useValue: images },
        { provide: UtilService, useValue: { dataURLtoBlob: () => new Blob(['x'], { type: 'image/png' }) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(EditImageComponent);
    component = fixture.componentInstance;
    component.props = props;
    component.croppedImageData = { image: 'data:image/png;base64,eA==' };
    // A file was picked; Speichern stays disabled until then
    component.imageName = 'pick.png';
    dismissed = [];
    component.dismissPopover.subscribe(value => dismissed.push(value));
    fixture.detectChanges();
  });

  it('saving uploads an image of the target kind and sets it as the display image', async () => {
    await component.saveImage();

    const [file, kind] = images.upload.calls.mostRecent().args;
    expect(file instanceof File).toBeTrue();
    expect(file.type).toBe('image/png');
    expect(kind).toBe('portrait');
    expect(images.setDisplayImage).toHaveBeenCalledWith('person', 'per1', 'portrait', 'new1');
    expect(dismissed).toEqual([true]);
  });

  it('a duplicate offers the existing image and uses it when accepted', async () => {
    images.findDuplicate.and.resolveTo(existing);

    click('Speichern');
    await settle();

    expect(component.duplicate).toBe(existing);
    expect(fixture.nativeElement.textContent).toContain('Dieses Bild gibt es schon.');
    expect(dismissed).toEqual([]);

    click('Vorhandenes verwenden');
    await settle();

    expect(images.setDisplayImage).toHaveBeenCalledWith('person', 'per1', 'portrait', 'dup1');
    expect(images.upload).not.toHaveBeenCalled();
    expect(dismissed).toEqual([true]);
  });

  it('a duplicate can be uploaded anyway', async () => {
    images.findDuplicate.and.resolveTo(existing);
    await component.saveImage();

    await component.uploadAnyway();

    expect(images.upload).toHaveBeenCalledTimes(1);
    expect(images.setDisplayImage).toHaveBeenCalledWith('person', 'per1', 'portrait', 'new1');
  });

  it('cannot save before a file is picked', () => {
    // A fresh fixture: changing the rendered one trips NG0100 (Eager view)
    const fresh = TestBed.createComponent(EditImageComponent);
    fresh.componentInstance.props = props;
    fresh.detectChanges();
    const save = Array.from(fresh.nativeElement.querySelectorAll('button'))
      .find((b: HTMLButtonElement) => b.textContent.trim() === 'Speichern') as HTMLButtonElement;
    expect(save.disabled).toBeTrue();
  });

  it('closes without saving on Abbrechen', () => {
    click('Abbrechen');
    expect(dismissed).toEqual([false]);
    expect(images.upload).not.toHaveBeenCalled();
  });

  it('removing takes a second click, clears the display image and keeps the image', async () => {
    await component.delete();
    expect(images.clearDisplayImage).not.toHaveBeenCalled();

    await component.delete();

    expect(images.clearDisplayImage).toHaveBeenCalledWith('person', 'per1', 'portrait');
    expect(dismissed).toEqual([true]);
  });

  it('shows the error and stays open when saving fails', async () => {
    images.setDisplayImage.and.rejectWith(new Error('Ein verborgenes Bild ist hier bereits gesetzt.'));

    click('Speichern');
    await settle();

    expect(fixture.nativeElement.textContent).toContain('Ein verborgenes Bild ist hier bereits gesetzt.');
    expect(dismissed).toEqual([]);
  });

  describe('sharing the current image', () => {
    /** A fresh fixture per case: changing the rendered one trips NG0100 (Eager view). */
    async function render(p: EditImageProps) {
      const fresh = TestBed.createComponent(EditImageComponent);
      fresh.componentInstance.props = p;
      fresh.detectChanges();
      await fresh.whenStable();
      fresh.detectChanges();
      return fresh;
    }

    function shareButton(f: ComponentFixture<EditImageComponent>): HTMLButtonElement | undefined {
      return Array.from(f.nativeElement.querySelectorAll('button'))
        .find((b: HTMLButtonElement) => b.textContent.trim() === 'Zugriff regeln') as HTMLButtonElement | undefined;
    }

    it('the owner opens the access dialog for the image itself', async () => {
      const fresh = await render(props);
      const closed: boolean[] = [];
      fresh.componentInstance.dismissPopover.subscribe(v => closed.push(v));

      shareButton(fresh)!.click();

      expect(images.ownerOf).toHaveBeenCalledWith('old');
      expect(TestBed.inject(PopoverService).showPopover).toHaveBeenCalledWith('Zugriff regeln', EditAccessComponent, {
        collection: 'images', documentId: 'old', ownerId: 'user-1',
      });
      expect(closed).toEqual([true]);
    });

    it('a player who does not own the image gets no button', async () => {
      images.ownerOf.and.resolveTo('someone-else');
      expect(shareButton(await render(props))).toBeUndefined();
    });

    it('a GM may share an image of someone else', async () => {
      images.ownerOf.and.resolveTo('someone-else');
      (TestBed.inject(AuthService) as any).user.isGM = true;
      expect(shareButton(await render(props))).toBeTruthy();
    });

    it('a GM may share an image without an owner', async () => {
      images.ownerOf.and.resolveTo(null);
      (TestBed.inject(AuthService) as any).user.isGM = true;
      expect(shareButton(await render(props))).toBeTruthy();
    });

    it('the button appears once the GM flag arrives after the editor opened', async () => {
      images.ownerOf.and.resolveTo('someone-else');
      const fresh = await render(props);
      expect(shareButton(fresh)).toBeUndefined();

      (TestBed.inject(AuthService) as any).user.isGM = true;
      // In the app the users row arriving triggers change detection
      fresh.changeDetectorRef.markForCheck();
      fresh.detectChanges();
      expect(shareButton(fresh)).toBeTruthy();
    });

    it('is hidden while a newly picked image waits to be saved', async () => {
      const fresh = TestBed.createComponent(EditImageComponent);
      fresh.componentInstance.props = props;
      fresh.componentInstance.imageName = 'new.png';
      fresh.detectChanges();
      await fresh.whenStable();
      fresh.detectChanges();
      expect(shareButton(fresh)).toBeUndefined();
    });

    it('without a current image there is nothing to share', async () => {
      images.ownerOf.calls.reset();
      const fresh = await render({ target: props.target });
      expect(shareButton(fresh)).toBeUndefined();
      expect(images.ownerOf).not.toHaveBeenCalled();
    });
  });
});
