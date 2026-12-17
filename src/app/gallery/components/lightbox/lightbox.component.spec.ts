import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { LightboxComponent } from './lightbox.component';
import type { TagTarget } from '../../../core/services/tag-target.service';

describe('LightboxComponent', () => {
  let fixture: ComponentFixture<LightboxComponent>;
  let component: LightboxComponent;
  let steps: number[];
  let closed: number;
  let nearEnd: number;

  const image = (id: string, links: any[] = []) => ({
    id, kind: 'scene', caption: '', altText: '', credit: '', date: null, links, url: `u/${id}`, largeUrl: `l/${id}`,
  }) as any;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [LightboxComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(LightboxComponent);
    component = fixture.componentInstance;
    component.images = [
      image('a', [
        { imageId: 'a', entityType: 'person', entityId: 'p1', role: 'portrait' },
        { imageId: 'a', entityType: 'person', entityId: 'hidden', role: 'depicts' },
      ]),
      image('b'),
      image('c'),
    ];
    component.targets = new Map<string, TagTarget>([['person:p1', { entityType: 'person', entityId: 'p1', name: 'Katun' }]]);
    steps = [];
    closed = 0;
    nearEnd = 0;
    component.indexChange.subscribe(i => steps.push(i));
    component.closed.subscribe(() => closed++);
    component.nearEnd.subscribe(() => nearEnd++);
    fixture.detectChanges();
  });

  function key(key: string, target?: HTMLElement) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true });
    (target ?? document).dispatchEvent(event);
  }

  it('steps with the arrow keys within the images and closes on Escape', () => {
    key('ArrowLeft');
    key('ArrowRight');
    key('Escape');
    expect(steps).toEqual([1]);
    expect(closed).toBe(1);
  });

  it('ignores keys typed into a field', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    key('ArrowRight', input);
    key('Escape', input);
    input.remove();
    expect(steps).toEqual([]);
    expect(closed).toBe(0);
  });

  it('names the tags it can, with their role, and leaves out the others', () => {
    const text = fixture.nativeElement.querySelector('.tags').textContent;
    expect(text).toContain('Katun');
    expect(text).toContain('Porträt');
    expect(fixture.nativeElement.querySelectorAll('.tags li').length).toBe(1);
  });

  it('asks for more images on the last one', () => {
    component.index = 2;
    component.ngOnChanges();
    expect(nearEnd).toBe(1);
  });
});
