import { BreakpointObserver } from '@angular/cdk/layout';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PanelService } from '../../../core/services/panel.service';
import { ToastService } from '../../../core/services/toast.service';
import { EnemyService } from '../../../enemies/services/enemy.service';
import { RulesService } from '../../../rules/services/rules.service';
import { CombatService } from '../../services/combat.service';
import { AddCombatantsComponent } from '../add-combatants/add-combatants.component';
import { CombatantPanelComponent } from '../combatant-panel/combatant-panel.component';
import { OverviewComponent } from './overview.component';

describe('OverviewComponent', () => {
  let fixture: ComponentFixture<OverviewComponent>;
  let user$: BehaviorSubject<any>;
  let combatants$: BehaviorSubject<any[]>;
  let narrow$: BehaviorSubject<{ matches: boolean }>;
  let panel: any;
  let toast: any;
  const tau = { id: 'c1', active: true, attributes: [], person: { id: 'tau', name: 'Tau', pc: true, owner: 'p', combatStats: { attacks: [{ id: 'a' }] } } };
  const ork = { id: 'c2', name: 'Ork', enemyId: 'e', active: true, attributes: [] };
  const query = (selector: string) => fixture.nativeElement.querySelector(selector);
  const count = (selector: string) => fixture.nativeElement.querySelectorAll(selector).length;

  beforeEach(async () => {
    localStorage.removeItem('combat-show-map');
    user$ = new BehaviorSubject<any>({ id: 'p', isGM: false });
    combatants$ = new BehaviorSubject<any[]>([tau, ork]);
    narrow$ = new BehaviorSubject({ matches: false });
    panel = { openView: jasmine.createSpy('openView').and.returnValue(true) };
    toast = { show: jasmine.createSpy('show') };
    await TestBed.configureTestingModule({
      imports: [OverviewComponent],
      providers: [
        { provide: AuthService, useValue: { user$ } },
        { provide: BreakpointObserver, useValue: { observe: () => narrow$ } },
        { provide: CombatService, useValue: { getCombatants: () => combatants$, getSession: () => of({ id: 's', round: 1, activeCombatantId: 'c2', placeName: 'Hafen' }) } },
        { provide: EnemyService, useValue: { getEnemies: () => of([]) } },
        { provide: EnemySchemaService, useValue: { getHealthThresholds: async () => [75, 50, 25] } },
        { provide: NavigationService, useValue: { setPageLabel: () => {} } },
        { provide: PanelService, useValue: panel },
        { provide: RulesService, useValue: { getRulesConfig: async () => ({ states: [] }) } },
        { provide: ToastService, useValue: toast },
      ],
    }).overrideComponent(OverviewComponent, { set: { imports: [], schemas: [NO_ERRORS_SCHEMA] } }).compileComponents();
    fixture = TestBed.createComponent(OverviewComponent);
    fixture.detectChanges();
  });

  afterEach(() => localStorage.removeItem('combat-show-map'));

  it('shows a card per combatant and the place', () => {
    expect(count('app-combatant')).toBe(2);
    expect(fixture.nativeElement.textContent).toContain('Ort: Hafen');
  });

  it('offers Hinzufügen once the GM role arrives', () => {
    expect(query('.add')).toBeNull();
    user$.next({ id: 'gm', isGM: true });
    fixture.detectChanges();
    query('.add').click();
    expect(panel.openView).toHaveBeenCalledWith('Zum Kampf hinzufügen', AddCombatantsComponent, {});
  });

  it('gives players on small screens their own card with attacks, then the order', () => {
    narrow$.next({ matches: true });
    fixture.detectChanges();
    expect(count('app-combatant')).toBe(1);
    expect(query('app-attacks')).not.toBeNull();
    expect(query('app-initiative-order')).not.toBeNull();
    user$.next({ id: 'gm', isGM: true });
    fixture.detectChanges();
    expect(count('app-combatant')).toBe(2);
  });

  it('switches to the map and remembers it', () => {
    query('.show-map').click();
    fixture.detectChanges();
    expect(query('app-combat-map')).not.toBeNull();
    expect(count('app-combatant')).toBe(0);
    expect(localStorage.getItem('combat-show-map')).toBe('true');
  });

  it('fills the pane with the players\' map, the order floating on it; the GM keeps the list beside it', () => {
    query('.show-map').click();
    fixture.detectChanges();
    expect(fixture.nativeElement).toHaveClass('fill');
    expect(query('app-combat-map > app-initiative-order')).not.toBeNull();
    user$.next({ id: 'gm', isGM: true });
    fixture.detectChanges();
    expect(fixture.nativeElement).not.toHaveClass('fill');
    expect(query('app-combat-map > app-initiative-order')).toBeNull();
    expect(query('.map > app-initiative-order')).not.toBeNull();
  });

  it('opens a combatant in the panel, or says that a form is open', () => {
    query('app-combatant').dispatchEvent(new Event('opened'));
    expect(panel.openView).toHaveBeenCalledWith('Tau', CombatantPanelComponent, { combatantId: 'c1' });
    panel.openView.and.returnValue(false);
    query('app-combatant').dispatchEvent(new Event('opened'));
    expect(toast.show).toHaveBeenCalled();
  });

  it('says when nobody is fighting', () => {
    combatants$.next([]);
    fixture.detectChanges();
    expect(query('app-turn-bar')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Gerade kämpft niemand');
  });
});
