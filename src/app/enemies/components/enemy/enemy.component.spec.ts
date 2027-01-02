import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, RouterModule, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { EnemyComponent } from './enemy.component';
import type { Enemy } from '../../models/enemy';
import { EnemyService } from '../../services/enemy.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PanelService } from '../../../core/services/panel.service';
import { ToastService } from '../../../core/services/toast.service';
import { CombatService } from '../../../combat/services/combat.service';
import { AddCombatantsComponent } from '../../../combat/components/add-combatants/add-combatants.component';
import { RulesService } from '../../../rules/services/rules.service';

describe('EnemyComponent', () => {
  const enemy: Enemy = {
    id: 'enemy-1', name: 'Ork', category: null, image: null, parentId: null,
    stats: {}, ownStats: {}, collection: 'enemies', access: [], differs: [], status: 'published', owner: null, variants: [],
  };

  const openView = jasmine.createSpy('openView');
  const store = jasmine.createSpy('store');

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
          store,
          getEnemyById: (id: string) => id === enemy.id ? result : of(null),
        } },
        { provide: NavigationService, useValue: { setPageLabel: jasmine.createSpy('setPageLabel') } },
        { provide: PanelService, useValue: { openView, openForm: jasmine.createSpy('openForm') } },
        { provide: ToastService, useValue: { show: () => {} } },
        { provide: CombatService, useValue: { getCombatants: () => of([{ id: 'c1', enemyId: 'enemy-1' }]) } },
        { provide: RulesService, useValue: { getRulesConfig: async () => ({ allowedAttributes: [] }) } },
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

  it('sends the enemy to the fight and says how many are there', () => {
    openView.calls.reset();
    openView.and.returnValue(true);
    const { fixture, result, element } = render({ fields: [] });
    result.next(enemy);
    fixture.detectChanges();
    expect(element.textContent).toContain('1 im Kampf');
    (element.querySelector('.to-combat') as HTMLElement).click();
    expect(openView).toHaveBeenCalledWith('Zum Kampf hinzufügen', AddCombatantsComponent, { enemyId: 'enemy-1' });
  });

  it('shows the picture upright, 4:5 like the combat card', () => {
    const { fixture, result, element } = render({ fields: [] });
    result.next(enemy);
    fixture.detectChanges();
    document.body.append(element);
    const picture = element.querySelector('.picture')!.getBoundingClientRect();
    expect(picture.height / picture.width).toBeCloseTo(5 / 4, 2);
    element.remove();
  });

  it('edits name and category without touching a variant\'s inherited values', async () => {
    store.and.resolveTo({ success: true });
    const { fixture, result, element } = render({ fields: [] });
    result.next({ ...enemy, parentId: 'b', ownStats: { asp: 5 }, stats: { asp: 5, lep: 30 }, base: { id: 'b', name: 'Basis', stats: { lep: 30 } } });
    fixture.detectChanges();
    (element.querySelector('[aria-label="Name und Kategorie bearbeiten"]') as HTMLElement).click();
    fixture.detectChanges();
    element.querySelector('input')!.value = 'Orkschamane';
    element.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(store).toHaveBeenCalledWith({ name: 'Orkschamane', category: '', stats: { asp: 5 } }, 'enemy-1');
    expect(element.querySelector('form')).toBeNull();
  });
});
