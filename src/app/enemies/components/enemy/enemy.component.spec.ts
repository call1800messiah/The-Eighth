import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, RouterModule, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { EnemyComponent } from './enemy.component';
import type { Enemy } from '../../models/enemy';
import { EnemyService } from '../../services/enemy.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PopoverService } from '../../../core/services/popover.service';

describe('EnemyComponent', () => {
  const enemy: Enemy = {
    id: 'enemy-1', name: 'Ork', category: null, image: null, parentId: null,
    stats: {}, ownStats: {}, differs: [], status: 'published', owner: null, variants: [],
  };

  function render(schema: { fields: [] } | null) {
    const result = new BehaviorSubject<Enemy | null | undefined>(undefined);
    const params = new BehaviorSubject(convertToParamMap({ id: enemy.id }));
    TestBed.configureTestingModule({
      declarations: [EnemyComponent],
      imports: [RouterModule],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { paramMap: params } },
        { provide: EnemyService, useValue: {
          schema$: of(schema),
          getEnemyById: (id: string) => id === enemy.id ? result : of(null),
        } },
        { provide: NavigationService, useValue: { setPageLabel: jasmine.createSpy('setPageLabel') } },
        { provide: PopoverService, useValue: { showPopover: jasmine.createSpy('showPopover') } },
      ],
    });
    const fixture = TestBed.createComponent(EnemyComponent);
    fixture.detectChanges();
    return { fixture, result, params, element: fixture.nativeElement as HTMLElement };
  }

  it('explains a missing schema without offering enemy actions', () => {
    const { fixture, result, element } = render(null);
    result.next(enemy);
    fixture.detectChanges();
    expect(element.textContent).toContain('kein Gegner-Schema');
    expect(element.querySelector('#btn-menu')).toBeNull();
    expect(element.querySelector('app-stat-block')).toBeNull();
    expect(element.querySelector('a').getAttribute('href')).toBe('/enemies');
  });

  it('shows an unavailable link only after loading and clears an earlier detail on navigation', () => {
    const { fixture, result, params, element } = render({ fields: [] });
    expect(element.textContent).not.toContain('nicht verfügbar');
    result.next(enemy);
    fixture.detectChanges();
    expect(element.querySelector('h1')?.textContent).toContain('Ork');
    params.next(convertToParamMap({ id: 'invalid' }));
    fixture.detectChanges();
    expect(element.querySelector('h1')).toBeNull();
    expect(element.textContent).toContain('nicht verfügbar');
    expect(element.querySelector('a').getAttribute('href')).toBe('/enemies');
  });
});
