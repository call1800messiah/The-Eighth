import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UiImageGridComponent } from './image-grid.component';
import type { GalleryImage } from '../../../core/models/gallery-image';

const image = (id: string, width: number | null, height: number | null, extra: Partial<GalleryImage> = {}): GalleryImage => ({
  id, storagePath: '', width, height, kind: 'scene', caption: '', altText: `Bild ${id}`, credit: '', date: null,
  owner: 'u1', createdAt: new Date(), shared: true, links: [], url: '', thumbUrl: `https://example.test/${id}.webp`, largeUrl: '',
  ...extra,
});

describe('UiImageGridComponent', () => {
  let fixture: ComponentFixture<UiImageGridComponent>;
  const tiles = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.ui-tile'));

  function render(inputs: Record<string, unknown>) {
    fixture = TestBed.createComponent(UiImageGridComponent);
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
  }

  it('sizes each tile by its aspect ratio, so rows fill the width uncropped', () => {
    render({ images: [image('a', 300, 200), image('b', 200, 400)] });
    expect(tiles()[0].style.flex).toBe('1.5 1 300px');
    expect(tiles()[1].style.flex).toBe('0.5 1 100px');
  });

  it('treats an image without a known size as 3:2', () => {
    render({ images: [image('a', null, null), image('b', 0, 0)] });
    expect(tiles()[0].style.flex).toBe('1.5 1 300px');
    expect(tiles()[1].style.flex).toBe('1.5 1 300px');
  });

  it('shows the original when a thumbnail cannot be rendered (a map too large for it)', () => {
    const base = 'https://example.test/storage/v1/';
    render({ images: [image('a', 300, 200, { thumbUrl: `${base}render/image/public/bucket/a.webp?width=400` })] });
    const img = tiles()[0].querySelector('img')!;
    img.dispatchEvent(new Event('error'));
    expect(img.src).toBe(`${base}object/public/bucket/a.webp`);
  });

  it('requests nothing for an image without a thumbnail', () => {
    render({ images: [image('a', 300, 200, { thumbUrl: '' })] });
    expect(tiles()[0].querySelector('img')!.hasAttribute('src')).toBeFalse();
  });

  it('labels each tile and opens it', () => {
    render({ images: [image('a', 300, 200)] });
    let opened: GalleryImage | undefined;
    fixture.componentInstance.open.subscribe(i => opened = i);
    expect(tiles()[0].getAttribute('aria-label')).toBe('Bild a');
    expect(tiles()[0].querySelector('.ui-tile__cap')!.textContent!.trim()).toBe('Bild a');
    tiles()[0].click();
    expect(opened?.id).toBe('a');
  });

  it('turns tiles into toggles while selecting', () => {
    render({ images: [image('a', 300, 200), image('b', 300, 200)], selectable: true, selected: new Set(['b']) });
    const toggled: string[] = [];
    let opened = false;
    fixture.componentInstance.toggle.subscribe(i => toggled.push(i.id));
    fixture.componentInstance.open.subscribe(() => opened = true);
    expect(tiles()[0].getAttribute('aria-pressed')).toBe('false');
    expect(tiles()[1].getAttribute('aria-pressed')).toBe('true');
    tiles()[0].click();
    expect(toggled).toEqual(['a']);
    expect(opened).toBeFalse();
  });

  it('disables what cannot be selected, only while selecting', () => {
    const inputs = { images: [image('a', 300, 200), image('b', 300, 200)], canSelect: (i: GalleryImage) => i.id === 'a' };
    render({ ...inputs, selectable: true });
    expect(tiles().map(t => t.disabled)).toEqual([false, true]);
    render(inputs);
    expect(tiles().map(t => t.disabled)).toEqual([false, false]);
  });

  it('has no pressed state outside selection', () => {
    render({ images: [image('a', 300, 200)] });
    expect(tiles()[0].hasAttribute('aria-pressed')).toBeFalse();
  });

  it('marks an image no player may see, for the GM', () => {
    render({ images: [image('a', 300, 200, { shared: false }), image('b', 300, 200)], showHidden: true });
    expect(tiles()[0].querySelector('.ui-tile__hidden')!.getAttribute('aria-label')).toBe('Für Spieler verborgen');
    expect(tiles()[1].querySelector('.ui-tile__hidden')).toBeNull();
  });

  it('shows the role pill where one applies', () => {
    render({ images: [image('a', 300, 200), image('b', 300, 200)], roleOf: (i: GalleryImage) => i.id === 'a' ? 'Porträt' : null });
    expect(tiles()[0].querySelector('.ui-tile__role')!.textContent!.trim()).toBe('Porträt');
    expect(tiles()[1].querySelector('.ui-tile__role')).toBeNull();
  });
});
