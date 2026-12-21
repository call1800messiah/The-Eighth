import { TestBed } from '@angular/core/testing';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { Subject } from 'rxjs';

import { NavigationService } from './navigation.service';

describe('NavigationService', () => {
  let service: NavigationService;
  let events: Subject<any>;

  beforeEach(() => {
    events = new Subject();
    TestBed.configureTestingModule({
      providers: [{ provide: Router, useValue: { events, navigate: jasmine.createSpy('navigate') } }],
    });
    service = TestBed.inject(NavigationService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });

  it('labels the page by its path, ignoring the query', () => {
    events.next(new NavigationEnd(1, '/notes?note=abc', '/notes?note=abc'));
    expect(service.pageLabel$.value).toBe('Notizen');
  });

  it('forgets the back link when the user navigates elsewhere', () => {
    service.setPageLabel('Katun', '/people');
    expect(service.showBackButton$.value).toBeTrue();
    events.next(new NavigationStart(2, '/places'));
    events.next(new NavigationEnd(2, '/places', '/places'));
    expect(service.showBackButton$.value).toBeFalse();
    expect(service.pageLabel$.value).toBe('Orte');
  });
});
