import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { CombatantMenuComponent } from './combatant-menu.component';
import { EditCombatantStatsComponent } from '../edit-combatant-stats/edit-combatant-stats.component';
import { AuthService } from '../../../core/services/auth.service';
import { PopoverService } from '../../../core/services/popover.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('CombatantMenuComponent', () => {
  let component: CombatantMenuComponent;
  let fixture: ComponentFixture<CombatantMenuComponent>;
  let auth: any;

  const button = () => Array.from<HTMLButtonElement>(fixture.nativeElement.querySelectorAll('button'))
    .find(b => b.textContent.includes('Werte bearbeiten'));

  function open(combatant: any, user: any) {
    auth.user = user;
    component.props = { id: 'c1', name: 'Ork 1', ...combatant } as any;
    fixture.detectChanges();
  }

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CombatantMenuComponent],
      providers: createComponentTestProviders(),
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    auth = TestBed.inject(AuthService);
    fixture = TestBed.createComponent(CombatantMenuComponent);
    component = fixture.componentInstance;
  });

  it('should create', () => {
    open({}, { id: 'u', isGM: false });
    expect(component).toBeTruthy();
  });

  it('offers "Werte bearbeiten" to a GM when the combatant has stats', () => {
    open({ stats: { lep: 30 } }, { id: 'gm', isGM: true });
    expect(button()).toBeTruthy();
  });

  it('hides it from a player', () => {
    open({ stats: { lep: 30 } }, { id: 'p', isGM: false });
    expect(button()).toBeUndefined();
  });

  it('hides it when the combatant has no stats', () => {
    open({ stats: null }, { id: 'gm', isGM: true });
    expect(button()).toBeUndefined();
  });

  it('shows it once the GM role arrives after the menu was created', () => {
    open({ stats: { lep: 30 } }, { id: 'u' });
    expect(button()).toBeUndefined();

    auth.user = { id: 'u', isGM: true };
    fixture.componentRef.changeDetectorRef.detectChanges();
    expect(button()).toBeTruthy();
  });

  it('closes itself and opens the stat editor with the combatant', () => {
    const popover = TestBed.inject(PopoverService) as any;
    popover.showPopover = jasmine.createSpy('showPopover');
    open({ stats: { lep: 30 } }, { id: 'gm', isGM: true });
    const dismissed = jasmine.createSpy('dismissed');
    component.dismissPopover.subscribe(dismissed);

    button().click();

    expect(dismissed).toHaveBeenCalled();
    expect(popover.showPopover).toHaveBeenCalledWith('Werte: Ork 1', EditCombatantStatsComponent, component.props);
  });
});
