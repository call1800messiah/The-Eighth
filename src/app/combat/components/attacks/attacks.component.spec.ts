import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { AttackRollService } from '../../services/attack-roll.service';
import { CombatService } from '../../services/combat.service';
import { DamageRequestService } from '../../services/damage-request.service';
import { AttacksComponent } from './attacks.component';

describe('AttacksComponent', () => {
  let fixture: ComponentFixture<AttacksComponent>;
  let rolls: any;
  const state = signal<any>({ check: null, damage: null });
  const spear = { id: 'a', name: 'Speer', at: 11, tp: '1W6+4' };
  const ork = { id: 'c2', name: 'Ork', active: true, attributes: [] };
  const damage = { rollId: 'd', name: 'Speer', total: 9, status: null, applied: null, targetName: null };
  const query = (selector: string) => fixture.nativeElement.querySelector(selector);

  function render(personId: string, user: any = { id: 'p1' }) {
    state.set({ check: null, damage: null });
    rolls = {
      busy: signal(false), state: jasmine.createSpy('state').and.callFake(() => state()),
      check: jasmine.createSpy('check'), damage: jasmine.createSpy('damage').and.resolveTo(true),
      confirm: jasmine.createSpy('confirm'), dealTo: jasmine.createSpy('dealTo'),
    };
    TestBed.configureTestingModule({
      imports: [AttacksComponent],
      providers: [
        { provide: AuthService, useValue: { user$: of(user) } },
        { provide: AttackRollService, useValue: rolls },
        { provide: CombatService, useValue: { getCombatants: () => of([{ id: 'c1', active: true, attributes: [], person: { id: 'tau', name: 'Tau', owner: 'p1' } }, ork]) } },
        { provide: DamageRequestService, useValue: { targetsFor: () => [ork] } },
      ],
    });
    fixture = TestBed.createComponent(AttacksComponent);
    fixture.componentRef.setInput('attacks', [spear]);
    fixture.componentRef.setInput('personId', personId);
    fixture.detectChanges();
  }

  it('shows only the values the attack has', () => {
    render('tau');
    expect(query('.at')).not.toBeNull();
    expect(query('.pa')).toBeNull();
    expect(query('.tp')).not.toBeNull();
  });

  it('rolls as the person\'s fighter', () => {
    render('tau');
    query('.at').dispatchEvent(new Event('roll'));
    (fixture.componentInstance as any).check(spear, 'attack');
    expect(rolls.check).toHaveBeenCalledWith({ key: 'tau', combatantId: 'c1' }, spear, 'attack');
  });

  it('lets a player choose a target, then waits for the GM', () => {
    render('tau');
    state.set({ check: null, damage });
    fixture.detectChanges();
    query('.target').click();
    expect(rolls.dealTo).toHaveBeenCalledWith('tau', ork, 'Ork', false);
    state.set({ check: null, damage: { ...damage, status: 'pending', targetName: 'Ork' } });
    fixture.detectChanges();
    expect(query('.target')).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Wartet auf SL');
  });

  it('offers no targets to somebody outside the fight', () => {
    render('absent');
    state.set({ check: null, damage });
    fixture.detectChanges();
    expect(query('.target')).toBeNull();
  });

  it('offers the confirmation roll', () => {
    render('tau');
    state.set({ damage: null, check: { name: 'AT Speer', result: { roll: 20, success: false }, outcome: 'Patzer', needsConfirmation: true } });
    fixture.detectChanges();
    query('.confirm').click();
    expect(rolls.confirm).toHaveBeenCalledWith('tau');
  });
});
