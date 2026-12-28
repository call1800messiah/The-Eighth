import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../core/services/toast.service';
import { CombatService } from '../../services/combat.service';
import { TurnBarComponent } from './turn-bar.component';

describe('TurnBarComponent', () => {
  let fixture: ComponentFixture<TurnBarComponent>;
  let user$: BehaviorSubject<any>;
  let combat: any;
  let toast: any;
  const query = (selector: string) => fixture.nativeElement.querySelector(selector);
  const press = (init: KeyboardEventInit, target: EventTarget = document.body) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }));

  beforeEach(() => {
    user$ = new BehaviorSubject<any>({ id: 'gm', isGM: true });
    combat = {
      nextTurn: jasmine.createSpy('nextTurn').and.resolveTo(true),
      previousTurn: jasmine.createSpy('previousTurn').and.resolveTo(true),
      restartTurns: jasmine.createSpy('restartTurns').and.resolveTo(true),
    };
    toast = { show: jasmine.createSpy('show') };
    TestBed.configureTestingModule({
      imports: [TurnBarComponent],
      providers: [
        { provide: AuthService, useValue: { user$ } },
        { provide: CombatService, useValue: combat },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(TurnBarComponent);
    fixture.componentRef.setInput('session', { id: 's', round: 3, activeCombatantId: 'ork', placeName: null });
    fixture.componentRef.setInput('combatants', [
      { id: 'ork', name: 'Ork', active: true, initiative: 14, attributes: [] },
      { id: 'tau', active: true, initiative: 9, attributes: [], person: { id: 'p', name: 'Tau', pc: true, owner: 'p1' } },
    ]);
    fixture.detectChanges();
  });

  it('shows the round and who is on turn', () => {
    expect(query('.round').textContent).toContain('3');
    expect(query('.who').textContent).toContain('Ork');
  });

  it('gives players a hint instead of the buttons', () => {
    user$.next({ id: 'p1', isGM: false });
    fixture.detectChanges();
    expect(query('.next')).toBeNull();
    expect(query('.hint').textContent).toContain('Tau ist als Nächstes dran');
    press({ key: 'n' });
    expect(combat.nextTurn).not.toHaveBeenCalled();
  });

  it('moves on with N and back with Shift+N', async () => {
    press({ key: 'n' });
    await fixture.whenStable();
    press({ key: 'N', shiftKey: true });
    await fixture.whenStable();
    expect(combat.nextTurn).toHaveBeenCalledTimes(1);
    expect(combat.previousTurn).toHaveBeenCalledTimes(1);
  });

  it('leaves N alone while typing and with Ctrl', () => {
    const input = document.createElement('input');
    document.body.append(input);
    press({ key: 'n' }, input);
    press({ key: 'n', ctrlKey: true });
    input.remove();
    expect(combat.nextTurn).not.toHaveBeenCalled();
  });

  it('takes one step at a time', async () => {
    let finish!: (ok: boolean) => void;
    combat.nextTurn.and.returnValue(new Promise(resolve => finish = resolve));
    query('.next').click();
    press({ key: 'n' });
    expect(combat.nextTurn).toHaveBeenCalledTimes(1);
    finish(false);
    await fixture.whenStable();
    expect(toast.show).toHaveBeenCalled();
  });

  it('starts over only after a confirmation', async () => {
    query('[aria-label="Neu beginnen"]').click();
    fixture.detectChanges();
    expect(combat.restartTurns).not.toHaveBeenCalled();
    query('.restart').click();
    await fixture.whenStable();
    expect(combat.restartTurns).toHaveBeenCalledTimes(1);
  });
});
