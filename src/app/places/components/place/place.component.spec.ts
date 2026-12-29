import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { PlaceComponent } from './place.component';
import { EditPlaceComponent } from '../edit-place/edit-place.component';
import { PlaceService } from '../../services/place.service';
import { InfoType } from '../../../core/enums/info-type.enum';
import { AuthService } from '../../../core/services/auth.service';
import { PopoverService } from '../../../core/services/popover.service';
import { PeopleService } from '../../../people/services/people.service';
import { UiImagePickerComponent } from '../../../shared/ui/image-picker/image-picker.component';
import { UiPageHeaderComponent } from '../../../shared/ui/page-header/page-header.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('PlaceComponent', () => {
  const loaded = signal(false);
  let fixture: ComponentFixture<PlaceComponent>;
  let params: BehaviorSubject<any>;
  let places: BehaviorSubject<any[]>;
  let infos: BehaviorSubject<Map<InfoType, any[]>>;
  const el = () => fixture.nativeElement as HTMLElement;
  const click = (label: string) => {
    (el().querySelector(`[aria-label="${label}"]`) as HTMLButtonElement).click();
    fixture.detectChanges();
  };

  const harbour = { id: 'h', name: 'Hafen', type: 'place', owner: 'gm', parent: { id: 'n', name: 'Nequaria' } };
  const city = {
    id: 'n', name: 'Nequaria', type: 'city', owner: 'gm', inhabitants: '12 000', imageId: 'img', image: 'https://example.test/n.webp',
    parent: { id: 'm', name: 'Myranor' }, parts: [harbour],
  };
  const all = [{ id: 'm', name: 'Myranor', type: 'landmass', owner: 'gm', parts: [city] }, city, harbour];

  function render(user: any = {}, id = 'n', list: any[] = all) {
    params = new BehaviorSubject(convertToParamMap({ id }));
    places = new BehaviorSubject(list);
    infos = new BehaviorSubject(new Map());
    const people = [
      { id: 'p1', name: 'Katun Drago', owner: 'gm', location: { id: 'n' }, title: 'Hafenmeister', profession: 'Händler' },
      { id: 'p2', name: 'Alrik Mein', owner: 'user-1', location: { id: 'n' }, profession: 'Söldner' },
      { id: 'p3', name: 'Fern', owner: 'gm', location: { id: 'm' } },
    ];
    TestBed.configureTestingModule({
      declarations: [PlaceComponent],
      imports: [UiPageHeaderComponent],
      providers: [
        ...createComponentTestProviders(),
        // The real router: the helper mocks it, and links need it.
        provideRouter([]),
        Router,
        { provide: AuthService, useValue: { user$: of({ id: 'user-1', isGM: false, ...user }) } },
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        { provide: PeopleService, useValue: { getPeople: () => of(people) } },
        { provide: PlaceService, useValue: { getPlaces: () => places, loaded, getPlaceInfos: () => infos } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(PlaceComponent);
    fixture.detectChanges();
  }

  it('shows the path, the type and the facts, with links', () => {
    render();
    expect(Array.from(el().querySelectorAll('.ui-crumbs a')).map(a => a.textContent)).toEqual(['Orte', 'Myranor']);
    expect(el().querySelector('.ui-kind')!.textContent).toContain('Stadt');
    const facts = el().querySelector('.ui-facts')!;
    expect(facts.textContent).toContain('12 000');
    expect(Array.from(facts.querySelectorAll('a')).map(a => a.getAttribute('href'))).toEqual(['/places/m', '/places/h']);
  });

  it('lists only the people whose whereabouts the viewer may know, named as they may see them', () => {
    render();
    expect(el().querySelector('.people')!.textContent).toContain('Alrik Mein');
    expect(el().querySelector('.people h2')!.textContent).toContain('· 1');
    expect(el().querySelector('.people')!.textContent).not.toContain('Katun');
  });

  it('names someone without title and surname when those are hidden', () => {
    render({ viewLocation: true });
    const people = el().querySelector('.people')!.textContent!;
    expect(people).toContain('Katun');
    expect(people).toContain('Händler');
    expect(people).not.toContain('Drago');
    expect(people).not.toContain('Hafenmeister');
  });

  it('lets only the owner and GMs edit, in place', () => {
    render();
    expect(el().querySelector('[aria-label="Ort bearbeiten"]')).toBeNull();
    TestBed.resetTestingModule();
    render({ isGM: true });
    click('Ort bearbeiten');
    expect(el().querySelector('app-edit-place')).not.toBeNull();
    expect(el().querySelector('ui-page-header')).toBeNull();
  });

  it('ends editing when another place is opened', () => {
    render({ isGM: true });
    click('Ort bearbeiten');
    params.next(convertToParamMap({ id: 'h' }));
    fixture.detectChanges();
    expect(el().querySelector('app-edit-place')).toBeNull();
    expect(el().querySelector('h1')!.textContent).toContain('Hafen');
  });

  it('picks the title image and adds a place in the panel', () => {
    render({ isGM: true });
    const popover = TestBed.inject(PopoverService);
    click('Titelbild wählen');
    expect(popover.showPopover).toHaveBeenCalledWith('Titelbild wählen', UiImagePickerComponent,
      { entityType: 'place', entityId: 'n', role: 'cover', currentId: 'img' });
    fixture.componentInstance.addPart(city as any);
    expect(popover.showPopover).toHaveBeenCalledWith('Neuer Ort in Nequaria', EditPlaceComponent, { parent: { id: 'n', name: 'Nequaria' } });
  });

  it('keeps its parts when the places or infos are reloaded, so an open entry is not lost', () => {
    render();
    const before = Array.from(el().querySelectorAll('ui-info-widget'));
    places.next(all.map(place => ({ ...place })));
    infos.next(new Map([[InfoType.Note, [{ id: 'i1', content: 'A' }]]]));
    fixture.detectChanges();
    expect(before.length).toBeGreaterThan(0);
    expect(Array.from(el().querySelectorAll('ui-info-widget')).every((widget, i) => widget === before[i])).toBeTrue();
  });

  it('tells loading from a place that is gone', () => {
    render({}, 'n', []);
    expect(el().textContent).toContain('Lädt');
    // Loaded, and there is nothing at all this viewer may see.
    loaded.set(true);
    places.next([]);
    fixture.detectChanges();
    expect(el().textContent).toContain('Ort nicht gefunden');
  });
});
