import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';

import { AsyncPipe, NgTemplateOutlet } from '@angular/common';

import { CombatMapPickerComponent } from './combat-map-picker.component';
import { CombatMapService } from '../../services/combat-map.service';
import { GALLERY_PAGE, GalleryService } from '../../../core/services/gallery.service';
import { TagTargetService } from '../../../core/services/tag-target.service';

describe('CombatMapPickerComponent', () => {
  let fixture: ComponentFixture<CombatMapPickerComponent>;
  let component: CombatMapPickerComponent;
  let maps: jasmine.SpyObj<CombatMapService>;
  let gallery: jasmine.SpyObj<GalleryService>;
  let dismissed: boolean[];

  const image = (id: string, width = 1600, height = 1000) =>
    ({ id, kind: 'combat_map', width, height, caption: '', altText: '', thumbUrl: `t/${id}`, links: [] }) as any;
  const tick = () => new Promise(resolve => setTimeout(resolve));

  /** Answers the place search and the search of all maps separately. */
  function searchResults(placeMaps: any[], allMaps: any[]) {
    gallery.search.and.callFake(async (filter: any) => filter.tags.length ? placeMaps : allMaps);
  }

  async function render(placeId: string | null, currentImageId: string | null = null) {
    maps.getPlaceId.and.resolveTo(placeId);
    fixture = TestBed.createComponent(CombatMapPickerComponent);
    component = fixture.componentInstance;
    component.props = { currentImageId };
    dismissed = [];
    component.dismissPopover.subscribe(value => dismissed.push(value));
    fixture.detectChanges();
    await tick();
    await tick();
    fixture.detectChanges();
  }

  const tiles = (selector: string) =>
    Array.from(fixture.nativeElement.querySelectorAll(`${selector} .map`)).map((el: any) => el.getAttribute('data-id'));

  beforeEach(async () => {
    maps = jasmine.createSpyObj<CombatMapService>('CombatMapService', ['getPlaceId', 'setPlace', 'useImage', 'uploadImage', 'removeImage', 'resetTokens']);
    maps.setPlace.and.resolveTo(true);
    maps.useImage.and.resolveTo(true);
    maps.uploadImage.and.resolveTo({ status: 'ok', imageId: 'new' });
    gallery = jasmine.createSpyObj<GalleryService>('GalleryService', ['search']);
    searchResults([], []);
    await TestBed.configureTestingModule({
      imports: [CombatMapPickerComponent],
      providers: [
        { provide: CombatMapService, useValue: maps },
        { provide: GalleryService, useValue: gallery },
        { provide: TagTargetService, useValue: {
          getTargetMap: () => of(new Map([['place:pl1', { entityType: 'place', entityId: 'pl1', name: 'Velkaran' }]])),
        } },
      ],
    }).overrideComponent(CombatMapPickerComponent, {
      // Without the shared module: its tag picker and image loading are not under test.
      set: { imports: [AsyncPipe, NgTemplateOutlet], schemas: [NO_ERRORS_SCHEMA] },
    }).compileComponents();
  });

  it('starts on the fight\'s place and lists its maps first, then the other maps', async () => {
    searchResults([image('p1'), image('p2')], [image('a1')]);
    await render('pl1');

    const [placeFilter, , placeLimit] = gallery.search.calls.argsFor(0);
    expect(placeFilter.kinds).toEqual(['combat_map']);
    expect(placeFilter.tags).toEqual([{ type: 'place', id: 'pl1' }]);
    expect(placeFilter.children).toBeTrue();
    expect(placeLimit).toBe(200);
    const [allFilter, offset] = gallery.search.calls.argsFor(1);
    expect(allFilter.kinds).toEqual(['combat_map']);
    expect(allFilter.tags).toEqual([]);
    expect(offset).toBe(0);

    expect(tiles('.place-maps')).toEqual(['p1', 'p2']);
    expect(tiles('.all-maps')).toEqual(['a1']);
    expect(fixture.nativeElement.textContent).toContain('Velkaran');
    expect(fixture.nativeElement.textContent).toContain('Karten dieses Ortes');
  });

  it('shows a map tagged with the place only once, in the place\'s group', async () => {
    searchResults([image('m1')], [image('m1'), image('m2')]);
    await render('pl1');
    expect(tiles('.place-maps')).toEqual(['m1']);
    expect(tiles('.all-maps')).toEqual(['m2']);
  });

  it('says there are no further maps when every map belongs to the place', async () => {
    searchResults([image('m1')], [image('m1')]);
    await render('pl1');
    expect(fixture.nativeElement.querySelector('.all-maps').textContent).toContain('Keine weiteren Karten.');
  });

  it('without a place lists all combat maps', async () => {
    searchResults([], [image('a1'), image('a2')]);
    await render(null);
    expect(gallery.search).toHaveBeenCalledTimes(1);
    expect(gallery.search.calls.argsFor(0)[0].tags).toEqual([]);
    expect(fixture.nativeElement.querySelector('.place-maps')).toBeNull();
    expect(tiles('.all-maps')).toEqual(['a1', 'a2']);
  });

  it('loads further maps page by page without repeating the place\'s', async () => {
    // A full first page: there may be more
    const firstPage = [image('p1'), ...Array.from({ length: GALLERY_PAGE - 1 }, (_, i) => image(`a${i}`))];
    searchResults([image('p1')], firstPage);
    await render('pl1');
    expect(component.otherMaps.length).toBe(GALLERY_PAGE - 1);
    gallery.search.and.resolveTo([image('next')]);
    await component.loadMore();
    expect(gallery.search.calls.mostRecent().args[1]).toBe(GALLERY_PAGE);
    expect(component.otherMaps.map(m => m.id)).not.toContain('p1');
    expect(component.otherMaps[GALLERY_PAGE - 1].id).toBe('next');
    expect(component.exhausted).toBeTrue();
  });

  it('offers further pages when the first page held only maps of the place', async () => {
    const placeMaps = Array.from({ length: GALLERY_PAGE }, (_, i) => image(`p${i}`));
    searchResults(placeMaps, placeMaps);
    await render('pl1');
    expect(component.otherMaps).toEqual([]);
    expect(fixture.nativeElement.querySelector('.all-maps app-loading-trigger')).not.toBeNull();
  });

  it('searches the place’s maps and all maps at once', async () => {
    gallery.search.and.callFake((filter: any) => new Promise(() => {}));
    maps.getPlaceId.and.resolveTo('pl1');
    fixture = TestBed.createComponent(CombatMapPickerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await tick();
    expect(gallery.search).toHaveBeenCalledTimes(2);
  });

  it('leaves out maps without a size, which would show as a blank area', async () => {
    searchResults([image('p0', 0, 0), image('p1')], [image('a0', 0, 0), image('a1')]);
    await render('pl1');
    expect(tiles('.place-maps')).toEqual(['p1']);
    expect(tiles('.all-maps')).toEqual(['a1']);
  });

  it('stops loading after a failed search instead of trying again and again', async () => {
    gallery.search.and.rejectWith(new Error('offline'));
    await render(null);
    expect(component.message).toBeTruthy();
    expect(fixture.nativeElement.querySelector('app-loading-trigger')).toBeNull();
    gallery.search.calls.reset();
    await component.loadMore();
    expect(gallery.search).not.toHaveBeenCalled();
  });

  it('ignores a second place while the first is being saved', async () => {
    await render(null);
    let saved!: (ok: boolean) => void;
    maps.setPlace.and.returnValue(new Promise(resolve => saved = resolve));
    const first = component.choosePlace({ entityType: 'place', entityId: 'pl1', name: 'A' });
    const second = component.choosePlace({ entityType: 'place', entityId: 'pl2', name: 'B' });
    saved(true);
    await Promise.all([first, second]);
    expect(maps.setPlace).toHaveBeenCalledOnceWith('pl1');
    expect(component.placeId).toBe('pl1');
  });

  it('choosing a place stores it on the fight and reloads', async () => {
    await render(null);
    gallery.search.calls.reset();
    await component.choosePlace({ entityType: 'place', entityId: 'pl1', name: 'Velkaran' });
    expect(maps.setPlace).toHaveBeenCalledWith('pl1');
    expect(component.placeId).toBe('pl1');
    expect(gallery.search.calls.argsFor(0)[0].tags).toEqual([{ type: 'place', id: 'pl1' }]);
  });

  it('removing the place clears it on the fight', async () => {
    await render('pl1');
    await component.choosePlace(null);
    expect(maps.setPlace).toHaveBeenCalledWith(null);
    expect(component.placeId).toBeNull();
  });

  it('keeps the place when it cannot be stored', async () => {
    await render(null);
    maps.setPlace.and.resolveTo(false);
    await component.choosePlace({ entityType: 'place', entityId: 'pl1', name: 'Velkaran' });
    expect(component.placeId).toBeNull();
    expect(component.message).toBeTruthy();
  });

  it('marks the current map', async () => {
    searchResults([], [image('a1'), image('a2')]);
    await render(null, 'a2');
    const active = fixture.nativeElement.querySelector('.map[aria-pressed="true"]');
    expect(active.getAttribute('data-id')).toBe('a2');
  });

  it('picking a map uses it and closes', async () => {
    searchResults([], [image('a1')]);
    await render(null);
    await component.pick(image('a1'));
    expect(maps.useImage).toHaveBeenCalledWith('a1');
    expect(dismissed).toEqual([true]);
  });

  it('stays open with a message when the map cannot be used', async () => {
    await render(null);
    maps.useImage.and.resolveTo(false);
    await component.pick(image('a1'));
    expect(dismissed).toEqual([]);
    expect(component.message).toBeTruthy();
  });

  it('uploads a new map for the chosen place and closes', async () => {
    await render('pl1');
    const file = new File(['x'], 'k.png', { type: 'image/png' });
    await component.upload({ target: { files: [file], value: 'k.png' } } as any);
    expect(maps.uploadImage).toHaveBeenCalledWith(file, 'pl1');
    expect(dismissed).toEqual([true]);
  });

  it('stays open when the uploaded map could not be tagged with the place', async () => {
    await render('pl1');
    maps.uploadImage.and.resolveTo({ status: 'untagged', imageId: 'new' });
    gallery.search.calls.reset();
    await component.upload({ target: { files: [new File(['x'], 'k.png', { type: 'image/png' })], value: '' } } as any);
    expect(dismissed).toEqual([]);
    expect(component.message).toContain('nicht dem Ort zugeordnet');
    // The new map is set: it is marked, and the lists are read again to show it
    expect(component.props.currentImageId).toBe('new');
    expect(gallery.search).toHaveBeenCalled();
  });

  it('resets the figures only after a confirmation', async () => {
    maps.resetTokens.and.resolveTo(true);
    await render(null);
    const click = (selector: string) => { fixture.nativeElement.querySelector(selector).click(); fixture.componentRef.changeDetectorRef.markForCheck(); fixture.detectChanges(); };
    click('.reset');
    expect(maps.resetTokens).not.toHaveBeenCalled();
    click('.confirm-reset');
    await tick();
    expect(maps.resetTokens).toHaveBeenCalledTimes(1);
    expect(dismissed).toEqual([true]);
  });

  it('says when the figures could not be reset', async () => {
    maps.resetTokens.and.resolveTo(false);
    await render(null);
    await component.resetTokens();
    expect(component.message).toContain('Aufstellung');
    expect(dismissed).toEqual([]);
  });

  it('offers to play without an image only when there is one', async () => {
    maps.removeImage.and.resolveTo(true);
    await render(null);
    expect(fixture.nativeElement.querySelector('.remove-image')).toBeNull();
    await render(null, 'a1');
    fixture.nativeElement.querySelector('.remove-image').click();
    await tick();
    expect(maps.removeImage).toHaveBeenCalledTimes(1);
    expect(dismissed).toEqual([true]);
  });

  it('refuses a file that is not a raster image', async () => {
    await render(null);
    await component.upload({ target: { files: [new File(['<svg/>'], 'x.svg', { type: 'image/svg+xml' })], value: '' } } as any);
    expect(maps.uploadImage).not.toHaveBeenCalled();
    expect(component.message).toBeTruthy();
  });

  it('drops the result of a load the place change superseded', async () => {
    let answerPlace!: (found: any[]) => void;
    gallery.search.and.callFake((filter: any) => filter.tags.length
      ? new Promise(resolve => answerPlace = resolve)
      : Promise.resolve([image('a1')]));
    maps.getPlaceId.and.resolveTo('pl1');
    fixture = TestBed.createComponent(CombatMapPickerComponent);
    component = fixture.componentInstance;
    component.props = { currentImageId: null };
    fixture.detectChanges();
    await tick();

    await component.choosePlace(null);
    answerPlace([image('stale')]);
    await tick();
    expect(component.placeMaps).toEqual([]);
    expect(component.otherMaps.map(m => m.id)).toEqual(['a1']);
  });
});
