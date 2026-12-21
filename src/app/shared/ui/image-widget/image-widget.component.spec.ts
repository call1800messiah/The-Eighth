import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject } from 'rxjs';

import { UiImageWidgetComponent } from './image-widget.component';
import { EntityImagesService } from '../../services/entity-images.service';

describe('UiImageWidgetComponent', () => {
  let fixture: ComponentFixture<UiImageWidgetComponent>;
  let result$: BehaviorSubject<{ images: any[]; more: boolean }>;
  let service: { watch: jasmine.Spy; galleryParams: jasmine.Spy; add: jasmine.Spy };
  const el = () => fixture.nativeElement as HTMLElement;
  const image = (id: string) => ({ id, altText: `Bild ${id}`, caption: '', kind: 'scene', thumbUrl: `https://example.test/${id}.webp` });

  function render(inputs: Record<string, unknown>, images: any[], more = false) {
    result$ = new BehaviorSubject({ images, more });
    service = {
      watch: jasmine.createSpy('watch').and.returnValue(result$),
      galleryParams: jasmine.createSpy('galleryParams').and.returnValue({ tag: 'place:pl1', sub: '0' }),
      add: jasmine.createSpy('add'),
    };
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: EntityImagesService, useValue: service }] });
    fixture = TestBed.createComponent(UiImageWidgetComponent);
    fixture.componentRef.setInput('entityType', 'place');
    fixture.componentRef.setInput('entityId', 'pl1');
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
  }

  it('shows the thumbnails, each opening the gallery on it', () => {
    render({}, [image('a'), image('b')]);
    expect(service.watch).toHaveBeenCalledWith('place', 'pl1');
    const links = Array.from(el().querySelectorAll<HTMLAnchorElement>('.ui-thumbs a'));
    expect(links.length).toBe(2);
    expect(links[0].getAttribute('href')).toContain('open=a');
    expect(links[0].getAttribute('href')).toContain('tag=place:pl1');
    expect(links[0].getAttribute('aria-label')).toBe('Bild a');
  });

  it('watches once when type and id change together', () => {
    render({}, [image('a')]);
    service.watch.calls.reset();
    fixture.componentRef.setInput('entityType', 'quest');
    fixture.componentRef.setInput('entityId', 'q1');
    fixture.detectChanges();
    expect(service.watch.calls.allArgs()).toEqual([['quest', 'q1']]);
  });

  it('quotes the thumbnail URL', () => {
    render({}, [{ ...image('a'), thumbUrl: 'https://example.test/a (1).webp' }]);
    expect((el().querySelector('.ui-thumbs i') as HTMLElement).style.backgroundImage).toBe('url("https://example.test/a (1).webp")');
  });

  it('says "In der Galerie" when all are shown and "Alle in der Galerie" when there are more', () => {
    render({}, [image('a')]);
    expect(el().querySelector('.ui-iw__link')!.textContent!.trim()).toBe('In der Galerie');
    result$.next({ images: [image('a')], more: true });
    fixture.detectChanges();
    expect(el().querySelector('.ui-iw__link')!.textContent!.trim()).toBe('Alle in der Galerie');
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
    expect(el().querySelector('.ui-thumbs--strip a')).not.toBeNull();
    expect(el().querySelector('.ui-iw__head')).toBeNull();
    render({ layout: 'strip', canAdd: true }, []);
    expect(el().textContent!.trim()).toBe('');
  });
});
