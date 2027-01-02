import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UiImagePickerComponent, PICKER_PAGE, cropFor } from './image-picker.component';
import { GalleryService } from '../../../core/services/gallery.service';
import { ImageService } from '../../../core/services/image.service';
import { PanelService } from '../../../core/services/panel.service';
import { ConfigService } from '../../../core/services/config.service';
import { EditImageComponent } from '../../components/edit-image/edit-image.component';

describe('UiImagePickerComponent', () => {
  let fixture: ComponentFixture<UiImagePickerComponent>;
  let gallery: { search: jasmine.Spy };
  let images: { setDisplayImage: jasmine.Spy; clearDisplayImage: jasmine.Spy };
  let panel: { openForm: jasmine.Spy };
  let dismissed: number;
  const el = () => fixture.nativeElement as HTMLElement;
  const image = (id: string) => ({ id, kind: 'portrait', altText: `Bild ${id}`, caption: '', thumbUrl: `https://example.test/${id}.webp` });

  async function render(role: 'portrait' | 'banner' | 'cover', tagged: any[], others: any[], currentId?: string) {
    gallery = { search: jasmine.createSpy('search').and.callFake((filter: any) => Promise.resolve(filter.tags.length ? tagged : others)) };
    images = { setDisplayImage: jasmine.createSpy('setDisplayImage').and.resolveTo(), clearDisplayImage: jasmine.createSpy('clearDisplayImage').and.resolveTo() };
    panel = { openForm: jasmine.createSpy('openForm').and.returnValue(true) };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: GalleryService, useValue: gallery },
        { provide: ImageService, useValue: images },
        { provide: PanelService, useValue: panel },
      ],
    });
    fixture = TestBed.createComponent(UiImagePickerComponent);
    dismissed = 0;
    fixture.componentInstance.closeForm.subscribe(() => dismissed++);
    fixture.componentInstance.props = { entityType: 'person', entityId: 'p1', role, currentId };
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
  }

  // The searches are plain promises, which whenStable() does not wait for.
  const settle = () => new Promise(resolve => setTimeout(resolve));

  const tiles = () => Array.from(el().querySelectorAll<HTMLButtonElement>('.ui-pick button'));

  it('shows the images tagged with the entity first, then all others of the kind, each once', async () => {
    await render('portrait', [image('mine')], [image('a'), image('mine'), image('b')]);
    expect(tiles().map(t => t.getAttribute('aria-label'))).toEqual(['Bild mine', 'Bild a', 'Bild b']);
    const [taggedFilter, , , options] = gallery.search.calls.first().args;
    expect(taggedFilter.tags).toEqual([{ type: 'person', id: 'p1' }]);
    expect(taggedFilter.kinds).toEqual(['portrait']);
    expect(options).toEqual({ displayFirst: true });
    const [othersFilter, offset, limit] = gallery.search.calls.mostRecent().args;
    expect(othersFilter.tags).toEqual([]);
    expect([offset, limit]).toEqual([0, PICKER_PAGE]);
  });

  it('uses portrait tiles for portraits and wide tiles for title images', async () => {
    await render('portrait', [], [image('a')]);
    expect(el().querySelector('.ui-pick')!.classList).toContain('ui-pick--portrait');
    await render('cover', [], [image('a')]);
    expect(el().querySelector('.ui-pick')!.classList).not.toContain('ui-pick--portrait');
    expect(gallery.search.calls.mostRecent().args[0].kinds).toEqual(['location', 'scene', 'banner']);
  });

  it('rings the current image', async () => {
    await render('portrait', [image('mine')], [image('a')], 'mine');
    expect(tiles()[0].getAttribute('aria-current')).toBe('true');
    expect(tiles()[1].hasAttribute('aria-current')).toBeFalse();
  });

  it('names the two groups, and none when nothing is tagged', async () => {
    const heads = () => Array.from(el().querySelectorAll('h3')).map(h => h.textContent);
    await render('portrait', [image('mine')], [image('a')]);
    expect(heads()).toEqual(['Schon markiert', 'Andere Bilder']);
    await render('portrait', [], [image('a')]);
    expect(heads()).toEqual([]);
  });

  it('removes the current image, which only unlinks it', async () => {
    await render('cover', [], [image('a')]);
    expect(el().querySelector('.ui-pick__remove')).toBeNull();
    await render('cover', [image('a')], [], 'a');
    const remove = el().querySelector('.ui-pick__remove') as HTMLButtonElement;
    expect(remove.textContent!.trim()).toBe('Titelbild entfernen');
    remove.click();
    await settle();
    expect(images.clearDisplayImage).toHaveBeenCalledWith('person', 'p1', 'cover');
    expect(dismissed).toBe(1);
  });

  it('sets the picked image and closes', async () => {
    await render('portrait', [], [image('a')]);
    tiles()[0].click();
    await settle();
    expect(images.setDisplayImage).toHaveBeenCalledWith('person', 'p1', 'portrait', 'a');
    expect(dismissed).toBe(1);
  });

  it('says why a pick failed and stays open', async () => {
    await render('portrait', [], [image('a')]);
    images.setDisplayImage.and.rejectWith(new Error('Ein verborgenes Bild ist hier bereits gesetzt.'));
    tiles()[0].click();
    await settle();
    fixture.detectChanges();
    expect(el().querySelector('.te-error')!.textContent).toContain('Ein verborgenes Bild ist hier bereits gesetzt.');
    expect(dismissed).toBe(0);
  });

  it('says so when a database error stops the pick', async () => {
    await render('portrait', [], [image('a')]);
    spyOn(console, 'error');
    images.setDisplayImage.and.rejectWith({ code: '42501', message: 'permission denied' });
    tiles()[0].click();
    await settle();
    fixture.detectChanges();
    expect(el().querySelector('.te-error')!.textContent).toContain('Das Bild wurde nicht gesetzt.');
  });

  it('says so when the images cannot be loaded', async () => {
    gallery = { search: jasmine.createSpy('search').and.rejectWith(new Error('network')) };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: GalleryService, useValue: gallery },
        { provide: ImageService, useValue: { setDisplayImage: jasmine.createSpy() } },
        { provide: PanelService, useValue: { openForm: jasmine.createSpy() } },
      ],
    });
    spyOn(console, 'error');
    fixture = TestBed.createComponent(UiImagePickerComponent);
    fixture.componentInstance.props = { entityType: 'person', entityId: 'p1', role: 'portrait' };
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
    expect(el().querySelector('.te-error')!.textContent).toContain('Die Bilder konnten nicht geladen werden.');
  });

  it('loads a page only once on a double click', async () => {
    await render('portrait', [], Array.from({ length: PICKER_PAGE }, (_, i) => image(`i${i}`)));
    gallery.search.calls.reset();
    const more = el().querySelector('.ui-pick__more') as HTMLButtonElement;
    more.click();
    more.click();
    await settle();
    expect(gallery.search).toHaveBeenCalledTimes(1);
  });

  it('uploads a banner as a banner, cropped in the banner ratio', async () => {
    await render('banner', [], []);
    (el().querySelector('.ui-pick__upload') as HTMLButtonElement).click();
    expect(panel.openForm).toHaveBeenCalledWith('Banner hochladen', EditImageComponent, {
      target: { entityType: 'person', entityId: 'p1', role: 'banner', kind: 'banner' },
      cropperSettings: ConfigService.imageSettings.banner,
    });
  });

  it('crops a portrait square, an enemy title image upright, other title images freely', () => {
    const props = (entityType: any, role: any) => ({ entityType, entityId: 'x', role });
    expect(cropFor(props('person', 'portrait'))).toBe(ConfigService.imageSettings.person);
    expect(cropFor(props('enemy', 'cover'))).toBe(ConfigService.imageSettings.enemy);
    expect(cropFor(props('place', 'cover'))).toBe(ConfigService.imageSettings.place);
    expect(cropFor(props('quest', 'cover'))).toBe(ConfigService.imageSettings.place);
  });

  it('loads more on request', async () => {
    await render('portrait', [], Array.from({ length: PICKER_PAGE }, (_, i) => image(`i${i}`)));
    (el().querySelector('.ui-pick__more') as HTMLButtonElement).click();
    await settle();
    expect(gallery.search.calls.mostRecent().args[1]).toBe(PICKER_PAGE);
  });

  it('offers no more when a page came back short', async () => {
    await render('portrait', [], [image('a')]);
    expect(el().querySelector('.ui-pick__more')).toBeNull();
  });

  it('crops and sets a new portrait in the image form, after closing the picker', async () => {
    await render('portrait', [], []);
    (el().querySelector('.ui-pick__upload') as HTMLButtonElement).click();
    expect(dismissed).toBe(1);
    expect(panel.openForm).toHaveBeenCalledWith('Porträt hochladen', EditImageComponent, {
      target: { entityType: 'person', entityId: 'p1', role: 'portrait', kind: 'portrait' },
      cropperSettings: ConfigService.imageSettings.person,
    });
  });
});
