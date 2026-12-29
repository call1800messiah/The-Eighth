import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';

import { PlaceListComponent } from './place-list.component';
import { EditPlaceComponent } from '../edit-place/edit-place.component';
import { PlaceService } from '../../services/place.service';
import { PopoverService } from '../../../core/services/popover.service';
import { UiTreeComponent } from '../../../shared/ui/tree/tree.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('PlaceListComponent', () => {
  let fixture: ComponentFixture<PlaceListComponent>;
  const el = () => fixture.nativeElement as HTMLElement;
  const names = () => Array.from(el().querySelectorAll('.ui-tree__name')).map(a => a.textContent!.trim());

  function render(places: any[], loaded = true) {
    TestBed.configureTestingModule({
      declarations: [PlaceListComponent],
      imports: [UiTreeComponent],
      providers: [
        ...createComponentTestProviders(),
        // The real router: the helper mocks it, and links need it.
        provideRouter([]),
        Router,
        { provide: PlaceService, useValue: { getPlaces: () => of(places), loaded: () => loaded } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PlaceListComponent);
    fixture.detectChanges();
  }

  function filter(text: string) {
    const input = el().querySelector('input')!;
    input.value = text;
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  const places = [
    { id: 'm', name: 'Myranor', type: 'landmass' },
    { id: 's', name: 'Küste', type: 'ocean', parent: { id: 'm' } },
    { id: 'n', name: 'Nequaria', type: 'city', parent: { id: 's' } },
    { id: 'g', name: 'Gareth', type: 'city' },
  ];

  beforeEach(() => localStorage.removeItem('places-filter'));
  afterEach(() => localStorage.removeItem('places-filter'));

  it('shows a hit with its path', () => {
    render(places);
    expect(names()).toEqual(['Gareth', 'Myranor', 'Küste']);
    filter('nequaria');
    expect(names()).toEqual(['Myranor', 'Küste', 'Nequaria']);
  });

  it('says it is loading, not that there is nothing', () => {
    render([], false);
    expect(el().querySelector('.quiet')!.textContent).toContain('Lädt');
    TestBed.resetTestingModule();
    render([]);
    expect(el().querySelector('.quiet')!.textContent).toContain('Noch keine Orte.');
  });

  it('remembers the filter', () => {
    render(places);
    filter('gareth');
    fixture.destroy();
    fixture = TestBed.createComponent(PlaceListComponent);
    fixture.detectChanges();
    expect(names()).toEqual(['Gareth']);
  });

  it('says why the list is empty', () => {
    render(places);
    expect(el().querySelector('.quiet')).toBeNull();
    filter('xyz');
    expect(el().querySelector('.quiet')!.textContent).toContain('Kein Ort passt zum Filter.');
  });

  it('opens the form for a new place', () => {
    render([]);
    expect(el().querySelector('.quiet')!.textContent).toContain('Noch keine Orte.');
    el().querySelector('button')!.click();
    expect(TestBed.inject(PopoverService).showPopover).toHaveBeenCalledWith('Neuer Ort', EditPlaceComponent, {});
  });
});
