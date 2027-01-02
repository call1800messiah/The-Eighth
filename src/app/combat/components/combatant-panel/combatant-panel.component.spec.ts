import { Component, NO_ERRORS_SCHEMA, input } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { ToastService } from '../../../core/services/toast.service';
import { EnemyService } from '../../../enemies/services/enemy.service';
import { RulesService } from '../../../rules/services/rules.service';
import { CheckRollService } from '../../../shared/services/check-roll.service';
import { CombatService } from '../../services/combat.service';
import { CombatantPanelComponent } from './combatant-panel.component';
import { UserService } from '../../../core/services/user.service';

// A plain element has a read-only `attributes` of its own.
@Component({ selector: 'ui-energy-strip', template: '' })
class EnergyStripStub {
  readonly attributes = input<unknown>();
  readonly canChange = input<boolean>();
}

describe('CombatantPanelComponent', () => {
  let fixture: ComponentFixture<CombatantPanelComponent>;
  let combatants$: BehaviorSubject<any[]>;
  let checks: any;
  const ork = {
    id: 'c1', name: 'Ork 1', enemyId: 'e', active: true, initiative: 12, states: null,
    attributes: [{ type: 'lep', current: 7, max: 30 }],
    stats: { mu: 13, lep: 30, rs: 3, old: 'x', attacks: [{ id: 'a', name: 'Axt', at: 11 }] },
  };
  const schema = { fields: [
    { key: 'mu', type: 'number' }, { key: 'lep', type: 'number' }, { key: 'rs', type: 'number' }, { key: 'attacks', type: 'group' },
  ] };
  const query = (selector: string) => fixture.nativeElement.querySelector(selector);

  async function render(user: any) {
    combatants$ = new BehaviorSubject<any[]>([ork]);
    checks = { rollAttribute: jasmine.createSpy('rollAttribute') };
    await TestBed.configureTestingModule({
      imports: [CombatantPanelComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { user$: of(user) } },
        { provide: CombatService, useValue: { getCombatants: () => combatants$ } },
        { provide: EnemyService, useValue: { getEnemies: () => of([{ id: 'e', name: 'Ork', category: 'Fußvolk' }]) } },
        { provide: EnemySchemaService, useValue: { schema$: of(schema), getHealthThresholds: async () => [75, 50, 25] } },
        { provide: RulesService, useValue: { getRulesConfig: async () => ({ allowedAttributes: [{ shortCode: 'mu', name: 'Mut', group: 'main', order: 1 }] }) } },
        { provide: CheckRollService, useValue: checks },
        { provide: ToastService, useValue: {} },
        { provide: UserService, useValue: { getUsers: () => of([]) } },
      ],
    }).overrideComponent(CombatantPanelComponent, { set: { imports: [EnergyStripStub], schemas: [NO_ERRORS_SCHEMA] } }).compileComponents();
    fixture = TestBed.createComponent(CombatantPanelComponent);
    fixture.componentRef.setInput('props', { combatantId: 'c1' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('gives the GM attacks, attributes to roll and the rest of the stat block', async () => {
    await render({ id: 'gm', isGM: true });
    expect(query('app-attacks')).not.toBeNull();
    query('.tiles ui-value-button').dispatchEvent(new Event('roll'));
    expect(checks.rollAttribute).toHaveBeenCalledWith('Mut', 13);
    const block = query('app-stat-block');
    expect(block.schema.fields.map((f: any) => f.key)).toEqual(['rs']);
    expect(block.stats).toEqual({ rs: 3, old: 'x' });
  });

  it('shows a player no more than the card does', async () => {
    await render({ id: 'p', isGM: false });
    expect(query('.te-health').textContent).toContain('kritisch');
    for (const selector of ['app-attacks', 'app-stat-block', '.tiles', 'ui-energy-strip', 'ui-roll-modifier']) {
      expect(query(selector)).withContext(selector).toBeNull();
    }
  });

  it('closes when the combatant is taken out of the fight', async () => {
    await render({ id: 'gm', isGM: true });
    const dismissed = jasmine.createSpy('dismissed');
    fixture.componentInstance.closeForm.subscribe(dismissed);
    combatants$.next([]);
    fixture.detectChanges();
    expect(dismissed).toHaveBeenCalled();
  });
});
