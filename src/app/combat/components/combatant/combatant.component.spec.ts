import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { CombatantComponent } from './combatant.component';
import { AuthService } from '../../../core/services/auth.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { BehaviorSubject } from 'rxjs';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('CombatantComponent', () => {
  let component: CombatantComponent;
  let fixture: ComponentFixture<CombatantComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CombatantComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: EnemySchemaService, useValue: { schema$: new BehaviorSubject({ fields: [] }), getHealthThresholds: () => Promise.resolve([75, 50, 25]) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(CombatantComponent);
    component = fixture.componentInstance;
    component.combatant = { id: 'c1', name: 'Test', initiative: 10, states: [] } as any;
    component.showAsList = false;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  // AuthService knows the role only once the users table has loaded, and the
  // combat list keeps this component across updates, so the check must read
  // the user when it runs.
  it('should see a GM role that arrives after creation', () => {
    const auth = TestBed.inject(AuthService) as any;
    Object.defineProperty(auth, 'user', { value: { id: 'u1' }, configurable: true, writable: true });
    expect(component.isOwnerOrCan('editHitPoints', 'someone')).toBeFalsy();

    auth.user = { id: 'u1', isGM: true };
    expect(component.isOwnerOrCan('editHitPoints', 'someone')).toBeTrue();
  });

  describe('with a viewer role', () => {
    let auth: any;
    const lep = (current: number, max: number) => [{ type: 'lep', current, max }];

    function render(combatant: any, user: any) {
      auth = TestBed.inject(AuthService) as any;
      auth.user = user;
      fixture.componentRef.setInput('combatant', { id: 'c1', active: true, initiative: 1, states: [], attributes: [], ...combatant });
      fixture.detectChanges();
    }
    const query = (selector: string) => fixture.nativeElement.querySelector(selector);
    const settle = async () => { await fixture.whenStable(); fixture.detectChanges(); };

    it('lets a GM expand an enemy to its stat block', async () => {
      render({ name: 'Ork 1', enemyId: 'e1', stats: { le: 30 } }, { id: 'gm', isGM: true });
      expect(query('.expand')).toBeTruthy();
      expect(query('app-stat-block')).toBeNull();
      query('.expand').click();
      fixture.detectChanges();
      expect(query('app-stat-block')).toBeTruthy();
    });

    it('shows an NPC read-only attributes and its combat stats', () => {
      render({ person: { id: 'p1', name: 'Bob', owner: 'x', attributes: lep(5, 10), combatStats: { le: 9 } } }, { id: 'gm', isGM: true });
      query('.expand').click();
      fixture.detectChanges();
      expect(query('app-attributes')).toBeTruthy();
      expect(query('app-stat-block')).toBeTruthy();
    });

    it('gives a non-GM no toggle', () => {
      render({ name: 'Ork 1', enemyId: 'e1', stats: { le: 30 } }, { id: 'p', isGM: false });
      expect(query('.expand')).toBeNull();
    });

    it('shows the toggle once the GM role arrives', () => {
      render({ name: 'Ork 1', enemyId: 'e1', stats: { le: 30 } }, { id: 'u' });
      expect(query('.expand')).toBeNull();
      auth.user = { id: 'u', isGM: true };
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      expect(query('.expand')).toBeTruthy();
    });

    it('shows a non-GM the health label instead of the bar', async () => {
      render({ name: 'Ork 1', enemyId: 'e1', attributes: lep(7, 30) }, { id: 'p', isGM: false });
      await settle();
      expect(query('.health-label').textContent).toContain('kritisch');
      expect(query('app-bar-attributes')).toBeNull();
    });

    it('still shows the bar of a PC to everyone', async () => {
      render({ person: { id: 'p1', name: 'Hero', pc: true, owner: 'x' }, attributes: lep(7, 30) }, { id: 'p', isGM: false });
      await settle();
      expect(query('app-bar-attributes')).toBeTruthy();
      expect(query('.health-label')).toBeNull();
    });

    it('does not show "kritisch" while the thresholds are still loading', () => {
      (TestBed.inject(EnemySchemaService) as any).getHealthThresholds = () => new Promise(() => {});
      fixture = TestBed.createComponent(CombatantComponent);
      auth = TestBed.inject(AuthService) as any;
      auth.user = { id: 'p', isGM: false };
      fixture.componentRef.setInput('combatant', { id: 'c1', name: 'Ork 1', enemyId: 'e1', active: true, initiative: 1, states: [], attributes: lep(20, 30) });
      fixture.detectChanges();
      expect(query('.health-label').textContent).not.toContain('kritisch');
    });

    it('shows no health label when max is 0', async () => {
      render({ name: 'Ork 1', attributes: lep(0, 0) }, { id: 'p', isGM: false });
      await settle();
      expect(query('.health-label')).toBeNull();
    });

    it('shows a GM the bar, not the label', async () => {
      render({ name: 'Ork 1', attributes: lep(7, 30) }, { id: 'gm', isGM: true });
      await settle();
      expect(query('app-bar-attributes')).toBeTruthy();
      expect(query('.health-label')).toBeNull();
    });

    describe('roll button', () => {
      const attacks = { attacks: [{ id: 'a', name: 'Dreizack', at: 10 }] };
      it('shows for a GM on an enemy with attacks', () => {
        render({ name: 'Ork 1', enemyId: 'e1', stats: attacks }, { id: 'gm', isGM: true });
        expect(query('.roll-attacks')).toBeTruthy();
      });
      it('shows for a player on their own PC with attacks', () => {
        render({ person: { id: 'p1', name: 'Hero', pc: true, owner: 'p', combatStats: attacks } }, { id: 'p', isGM: false });
        expect(query('.roll-attacks')).toBeTruthy();
      });
      it('hides for a player on a foreign PC', () => {
        render({ person: { id: 'p1', name: 'Hero', pc: true, owner: 'x', combatStats: attacks } }, { id: 'p', isGM: false });
        expect(query('.roll-attacks')).toBeNull();
      });
      it('hides without attacks', () => {
        render({ name: 'Ork 1', stats: {} }, { id: 'gm', isGM: true });
        expect(query('.roll-attacks')).toBeNull();
        render({ name: 'Ork 1', stats: { attacks: [] } }, { id: 'gm', isGM: true });
        expect(query('.roll-attacks')).toBeNull();
      });
    });
  });
});
