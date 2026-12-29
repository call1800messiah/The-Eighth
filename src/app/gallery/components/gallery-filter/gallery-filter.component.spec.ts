import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { GalleryFilterComponent } from './gallery-filter.component';
import { DEFAULT_FILTER, GalleryFilter } from '../../../core/models/gallery-filter';

describe('GalleryFilterComponent', () => {
  let fixture: ComponentFixture<GalleryFilterComponent>;
  let emitted: GalleryFilter[];

  function render(filter: GalleryFilter, isGM = false) {
    fixture = TestBed.createComponent(GalleryFilterComponent);
    fixture.componentInstance.filter = filter;
    fixture.componentInstance.isGM = isGM;
    emitted = [];
    fixture.componentInstance.filterChange.subscribe(f => emitted.push(f));
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [GalleryFilterComponent],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
  });

  it('toggles a kind', () => {
    render({ ...DEFAULT_FILTER, kinds: ['scene'] });
    const buttons = fixture.nativeElement.querySelectorAll('.kinds .te-chip');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[1].getAttribute('aria-pressed')).toBe('false');
    (buttons[0] as HTMLButtonElement).click();
    (buttons[1] as HTMLButtonElement).click();
    expect(emitted.map(f => f.kinds)).toEqual([[], ['scene', 'portrait']]);
  });

  it('adds and removes a tag', () => {
    render(DEFAULT_FILTER);
    fixture.componentInstance.addTag({ entityType: 'place', entityId: 'pl1', name: 'Docks' });
    expect(emitted[0].tags).toEqual([{ type: 'place', id: 'pl1' }]);

    render({ ...DEFAULT_FILTER, tags: [{ type: 'place', id: 'pl1' }] });
    expect(fixture.nativeElement.querySelector('.te-token__tag').textContent).toContain('Unbekannt');
    (fixture.nativeElement.querySelector('.te-token__tag button') as HTMLButtonElement).click();
    expect(emitted[0].tags).toEqual([]);
  });

  it('offers the visibility filter to GMs only', () => {
    render(DEFAULT_FILTER);
    expect(fixture.nativeElement.querySelector('#gallery-visibility')).toBeNull();
    render(DEFAULT_FILTER, true);
    const select = fixture.nativeElement.querySelector('#gallery-visibility') as HTMLSelectElement;
    select.value = 'hidden';
    select.dispatchEvent(new Event('change'));
    expect(emitted[0].visibility).toBe('hidden');
  });
});
