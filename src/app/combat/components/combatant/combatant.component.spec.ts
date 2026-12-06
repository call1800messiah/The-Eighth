import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { CombatantComponent } from './combatant.component';
import { AuthService } from '../../../core/services/auth.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('CombatantComponent', () => {
  let component: CombatantComponent;
  let fixture: ComponentFixture<CombatantComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CombatantComponent],
      providers: createComponentTestProviders(),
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
});
