import { CombatService } from '../../../combat/services/combat.service';
import { DiceRollerService } from '../../../dice/services/dice-roller.service';
import { CheckRollService } from '../../../shared/services/check-roll.service';
import { DEFAULT_COMBAT_ROLL_RULES } from '../../../combat/attack-rolls';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';

import { StatsComponent } from './stats.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { AuthService } from '../../../core/services/auth.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { dsa4 } from '../../../../../libs/stat-blocks/testing/dsa4';

describe('StatsComponent', () => {
  let component: StatsComponent;
  let fixture: ComponentFixture<StatsComponent>;
  let auth: { user: any };

  beforeEach(async () => {
    // AuthService emits the session user before the users table has loaded,
    // so isGM is missing at first; the sidebar creates this component then.
    auth = { user: { id: 'gm-1' } };
    await TestBed.configureTestingModule({
      declarations: [StatsComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: AuthService, useValue: { get user() { return auth.user; }, user$: of(auth.user) } },
        { provide: EnemySchemaService, useValue: { getSchema: () => Promise.resolve(dsa4) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(StatsComponent);
    component = fixture.componentInstance;
    component.person = { id: 'p1', name: 'Test', owner: 'user-2' } as any;
    component.ngOnChanges();
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('does not let a non-owner edit', () => {
    expect(component.isOwnerOrCan('editStats')).toBeFalse();
  });

  it('keeps shared stats read-only', () => {
    auth.user = { id: 'user-3', viewStats: true };
    expect(component.isOwnerOrCan('editHitPoints')).toBeFalse();
    expect(component.isOwnerOrCan('editStats')).toBeFalse();
  });

  it('lets a GM edit once the GM role arrives after creation', () => {
    auth.user = { id: 'gm-1', isGM: true };
    expect(component.isOwnerOrCan('editStats')).toBeTrue();
  });

  it('shows combat stats from an enemy with the stat block', async () => {
    component.person = { id: 'p1', name: 'Uul', owner: 'user-2', combatStats: { gs: '4/5/20' } } as any;
    component.ngOnChanges();
    component.ngOnInit();
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const block = fixture.nativeElement.querySelector('app-stat-block');
    expect(block).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Kampfwerte');
  });

  it('shows no combat stats section without combat stats', async () => {
    await fixture.whenStable();
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('app-stat-block')).toBeNull();
  });

  it('uses the easier modifier for AT exactly once and publishes the result', async () => {
    const combat = TestBed.inject(CombatService);
    combat.getCombatants = () => of([]);
    const dice = TestBed.inject(DiceRollerService);
    dice.rollCheck = jasmine.createSpy().and.resolveTo({ id: 'check', roll: 14 });
    TestBed.inject(EnemySchemaService).getCombatRollRules = async () => DEFAULT_COMBAT_ROLL_RULES;
    const checks = TestBed.inject(CheckRollService);
    checks.setModifier(3);
    await component.roll('attack', { id: 'a', name: 'Speer', at: 11 });
    expect(dice.rollCheck).toHaveBeenCalledWith('attack', null, 'Speer', 11, -3);
    expect(checks.modifier()).toBe(0);
    expect(checks.lastRoll()?.success).toBeTrue();
  });

  it('only writes initiative for an editable character already fighting', async () => {
    const combat = TestBed.inject(CombatService);
    combat.getCombatants = () => of([{ id: 'fighter', active: true, person: component.person } as any]);
    combat.setInitiative = jasmine.createSpy().and.resolveTo(true);
    const dice = TestBed.inject(DiceRollerService);
    dice.rollInitiative = jasmine.createSpy().and.resolveTo({ id: 'r', total: 14 });
    auth.user = { id: 'user-3', viewStats: true };
    await component.roll('initiative', undefined, '10+1W6');
    expect(combat.setInitiative).not.toHaveBeenCalled();
    auth.user = { id: 'user-2' };
    await component.roll('initiative', undefined, '10+1W6');
    expect(dice.rollInitiative).toHaveBeenCalledWith('fighter', '10+1W6');
    expect(combat.setInitiative).toHaveBeenCalledWith('fighter', 14, true);
  });

  it('rolls the initiative of an NPC from its stat block', async () => {
    TestBed.inject(CombatService).getCombatants = () => of([]);
    const dice = TestBed.inject(DiceRollerService);
    dice.rollInitiative = jasmine.createSpy().and.resolveTo({ id: 'r', total: 20 });
    component.person = { id: 'p1', name: 'Uul', owner: 'user-2', combatStats: { ini: '16+1W6' } } as any;
    component.ngOnChanges();
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
    const button = fixture.nativeElement.querySelector('ui-value-button');
    expect(button.value).toBe('INI 16+1W6');
    button.dispatchEvent(new Event('roll'));
    await fixture.whenStable();
    expect(dice.rollInitiative).toHaveBeenCalledWith(null, '16+1W6');
  });

  describe('a critical or fumble', () => {
    let dice: DiceRollerService;
    let checks: CheckRollService;
    const attack = { id: 'a', name: 'Speer', at: 11 };
    const button = () => {
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      return fixture.nativeElement.querySelector('.confirm') as HTMLButtonElement | null;
    };

    function setup(roll: number, rules = DEFAULT_COMBAT_ROLL_RULES) {
      TestBed.inject(CombatService).getCombatants = () => of([]);
      TestBed.inject(EnemySchemaService).getCombatRollRules = async () => rules;
      dice = TestBed.inject(DiceRollerService);
      dice.rollCheck = jasmine.createSpy().and.resolveTo({ id: 'check', roll });
      dice.rollConfirmation = jasmine.createSpy().and.resolveTo(5);
      checks = TestBed.inject(CheckRollService);
      component.person = { id: 'p1', name: 'Uul', owner: 'user-2', combatStats: { attacks: [attack] } } as any;
      component.ngOnChanges();
    }

    it('offers the confirmation roll and reports it', async () => {
      setup(20);
      await component.roll('attack', attack);
      expect(checks.lastRoll()?.outcome).toBe('Patzer, noch nicht bestätigt');
      button()!.click();
      await fixture.whenStable();
      expect(dice.rollConfirmation).toHaveBeenCalledOnceWith('check');
      expect(checks.lastRoll()?.outcome).toBe('Patzer nicht bestätigt');
      expect(button()).toBeNull();
    });

    it('can be confirmed again when saving fails', async () => {
      setup(1);
      dice.rollConfirmation = jasmine.createSpy().and.rejectWith(new Error('network'));
      await component.roll('attack', attack);
      button()!.click();
      await fixture.whenStable();
      expect(button()?.disabled).toBeFalse();
    });

    it('is final when the rules ask for no confirmation', async () => {
      const { fumble } = DEFAULT_COMBAT_ROLL_RULES;
      setup(20, { ...DEFAULT_COMBAT_ROLL_RULES, fumble: { ...fumble, confirm: false } });
      await component.roll('attack', attack);
      expect(checks.lastRoll()?.outcome).toBe('Patzer');
      expect(button()).toBeNull();
    });
  });

  describe('attacks', () => {
    async function render(person: any, user: any) {
      auth.user = user;
      component.person = person;
      component.ngOnChanges();
      component.ngOnInit();
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    }

    it('shows the edit button to the owner', async () => {
      await render({ id: 'p1', name: 'Uul', owner: 'user-2', combatStats: { gs: '4' } }, { id: 'user-2' });
      expect(fixture.nativeElement.querySelector('.edit-attacks')).not.toBeNull();
    });

    it('shows the edit button to a GM', async () => {
      await render({ id: 'p1', name: 'Uul', owner: 'user-2', combatStats: { gs: '4' } }, { id: 'gm-1', isGM: true });
      expect(fixture.nativeElement.querySelector('.edit-attacks')).not.toBeNull();
    });

    it('hides the edit button from another player', async () => {
      await render({ id: 'p1', name: 'Uul', owner: 'user-2', combatStats: { gs: '4' } }, { id: 'user-3' });
      expect(fixture.nativeElement.querySelector('.edit-attacks')).toBeNull();
    });

    it('shows the Kampfwerte box without combat stats when the schema has attacks', async () => {
      await render({ id: 'p1', name: 'Uul', owner: 'user-2', combatStats: null }, { id: 'user-2' });
      expect(fixture.nativeElement.textContent).toContain('Kampfwerte');
      expect(fixture.nativeElement.querySelector('app-stat-block')).toBeNull();
    });

    it('shows no empty Kampfwerte box to a viewer who cannot edit', async () => {
      await render({ id: 'p1', name: 'Uul', owner: 'user-2', combatStats: null }, { id: 'user-3' });
      expect(fixture.nativeElement.querySelector('section')).toBeNull();
    });

    it('shows no box and no button when the game system has no schema', async () => {
      (TestBed.inject(EnemySchemaService) as any).getSchema = () => Promise.resolve(null);
      await render({ id: 'p1', name: 'Uul', owner: 'user-2', combatStats: null }, { id: 'user-2' });
      expect(fixture.nativeElement.querySelector('app-stat-block')).toBeNull();
      expect(fixture.nativeElement.querySelector('.edit-attacks')).toBeNull();
    });
  });
});
