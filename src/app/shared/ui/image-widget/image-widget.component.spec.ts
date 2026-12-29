import { Component, EventEmitter, Input, Output } from '@angular/core';
import { By } from '@angular/platform-browser';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { UiImageWidgetComponent } from './image-widget.component';
import { EntityImagesService } from '../../services/entity-images.service';
import { TagTargetService } from '../../../core/services/tag-target.service';
import { LightboxComponent } from '../../../gallery/components/lightbox/lightbox.component';

@Component({ selector: 'app-lightbox', template: '' })
class LightboxStub {
  @Input() images: any[] = [];
  @Input() index = 0;
  @Input() targets: unknown;
  @Output() indexChange = new EventEmitter<number>();
  @Output() closed = new EventEmitter<void>();
}

describe('UiImageWidgetComponent', () => {
  let fixture: ComponentFixture<UiImageWidgetComponent>;
  let result$: BehaviorSubject<{ images: any[]; failed: boolean }>;
  let service: { watchAll: jasmine.Spy; galleryParams: jasmine.Spy; add: jasmine.Spy };
  const el = () => fixture.nativeElement as HTMLElement;
  const image = (id: string) => ({ id, altText: `Bild ${id}`, caption: '', kind: 'scene', thumbUrl: `https://example.test/${id}.webp` });

  function render(inputs: Record<string, unknown>, images: any[], failed = false) {
    result$ = new BehaviorSubject({ images, failed });
    service = {
      watchAll: jasmine.createSpy('watchAll').and.returnValue(result$),
      galleryParams: jasmine.createSpy('galleryParams').and.returnValue({ tag: 'place:pl1', sub: '0' }),
      add: jasmine.createSpy('add'),
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: EntityImagesService, useValue: service },
        { provide: TagTargetService, useValue: { getTargetMap: () => of(new Map()) } },
      ],
    });
    TestBed.overrideComponent(UiImageWidgetComponent, { remove: { imports: [LightboxComponent] }, add: { imports: [LightboxStub] } });
    fixture = TestBed.createComponent(UiImageWidgetComponent);
    fixture.componentRef.setInput('entityType', 'place');
    fixture.componentRef.setInput('entityId', 'pl1');
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
  }

  const thumbs = () => Array.from(el().querySelectorAll<HTMLButtonElement>('.ui-thumbs button'));
  const lightbox = () => fixture.debugElement.query(By.directive(LightboxStub))?.componentInstance as LightboxStub | undefined;

  it('opens the lightbox over the page on a thumbnail, with every image', () => {
    render({}, Array.from({ length: 14 }, (_, i) => image(`i${i}`)));
    expect(service.watchAll).toHaveBeenCalledWith('place', 'pl1');
    expect(thumbs().length).toBe(12);
    expect(thumbs()[1].getAttribute('aria-label')).toBe('Bild i1');
    expect(lightbox()).toBeUndefined();

    thumbs()[1].click();
    fixture.detectChanges();
    expect(lightbox()!.index).toBe(1);
    expect(lightbox()!.images.length).toBe(14);

    lightbox()!.indexChange.emit(13);
    fixture.detectChanges();
    expect(lightbox()!.index).toBe(13);

    lightbox()!.closed.emit();
    fixture.detectChanges();
    expect(lightbox()).toBeUndefined();
  });

  it('stays on the open image when the order changes, and closes when it is gone', () => {
    render({}, [image('a'), image('b')]);
    thumbs()[0].click();
    result$.next({ images: [image('new'), image('a')], failed: false });
    fixture.detectChanges();
    expect(lightbox()!.index).toBe(1);
    result$.next({ images: [image('new')], failed: false });
    fixture.detectChanges();
    expect(lightbox()).toBeUndefined();
    // Tagged again: it does not open by itself.
    result$.next({ images: [image('new'), image('a')], failed: false });
    fixture.detectChanges();
    expect(lightbox()).toBeUndefined();
  });

  it('says so when the images cannot be loaded', () => {
    render({ canAdd: true }, [], true);
    expect(el().querySelector('.te-error')!.textContent).toContain('konnten nicht geladen werden');
  });

  it('watches once when type and id change together', () => {
    render({}, [image('a')]);
    service.watchAll.calls.reset();
    fixture.componentRef.setInput('entityType', 'quest');
    fixture.componentRef.setInput('entityId', 'q1');
    fixture.detectChanges();
    expect(service.watchAll.calls.allArgs()).toEqual([['quest', 'q1']]);
  });

  it('shows the original when a thumbnail cannot be rendered', () => {
    const base = 'https://example.test/storage/v1/';
    render({}, [{ ...image('a'), thumbUrl: `${base}render/image/public/bucket/a.webp?width=400` }]);
    const img = thumbs()[0].querySelector('img')!;
    img.dispatchEvent(new Event('error'));
    expect(img.src).toBe(`${base}object/public/bucket/a.webp`);
  });

  it('counts the images and links to the gallery', () => {
    render({}, [image('a')]);
    expect(el().querySelector('h2')!.textContent).toBe('Bilder · 1');
    expect(el().querySelector('.ui-iw__link')!.textContent!.trim()).toBe('In der Galerie');
    expect(el().querySelector('.ui-iw__link')!.getAttribute('href')).toContain('tag=place:pl1');
    result$.next({ images: Array.from({ length: 22 }, (_, i) => image(`i${i}`)), failed: false });
    fixture.detectChanges();
    expect(el().querySelector('.ui-iw__link')!.textContent!.trim()).toBe('Alle 22 in der Galerie');
  });

  it('offers + only to someone who may add', () => {
    render({}, [image('a')]);
    expect(el().querySelector('button[aria-label="Bild hinzufügen"]')).toBeNull();
    render({ canAdd: true }, [image('a')]);
    (el().querySelector('button[aria-label="Bild hinzufügen"]') as HTMLButtonElement).click();
    expect(service.add).toHaveBeenCalledWith('place', 'pl1');
  });

  it('is invisible when empty, for someone who may not add', () => {
    render({}, []);
    expect(el().textContent!.trim()).toBe('');
  });

  it('shows only the head with "Bild hinzufügen" when empty, for someone who may add', () => {
    render({ canAdd: true }, []);
    expect(el().querySelector('.ui-thumbs')).toBeNull();
    expect(el().querySelector('.ui-iw__link')).toBeNull();
    expect(el().querySelector('button')!.textContent).toContain('Bild hinzufügen');
  });

  it('shows a strip of small thumbnails only, and nothing when empty', () => {
    render({ layout: 'strip' }, [image('a')]);
    expect(el().querySelector('.ui-thumbs--strip button')).not.toBeNull();
    expect(el().querySelector('.ui-iw__head')).toBeNull();
    render({ layout: 'strip', canAdd: true }, []);
    expect(el().textContent!.trim()).toBe('');
  });
});
