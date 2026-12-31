import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { CheckRollService } from './check-roll.service';
import { DiceRollerService } from '../../dice/services/dice-roller.service';
import { ToastService } from '../../core/services/toast.service';
import { AuthService } from '../../core/services/auth.service';

describe('CheckRollService', () => {
  let service: CheckRollService;
  let dice: { attributeCheck: jasmine.Spy; skillCheck: jasmine.Spy; edition: number | null };
  let toast: { show: jasmine.Spy };
  let user$: BehaviorSubject<{ id: string } | null>;

  const outcome = (values: Partial<{ dice: number[]; result: number; special: number; success: boolean; saved: Promise<boolean> }>) =>
    ({ dice: [10], result: 2, special: 0, success: true, saved: Promise.resolve(true), ...values });

  function setup(edition: number | null) {
    dice = {
      edition,
      attributeCheck: jasmine.createSpy('attributeCheck').and.returnValue(outcome({})),
      skillCheck: jasmine.createSpy('skillCheck').and.returnValue(outcome({ dice: [4, 12, 9], result: 14 })),
    };
    toast = { show: jasmine.createSpy('show') };
    user$ = new BehaviorSubject<{ id: string } | null>({ id: 'u1' });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: DiceRollerService, useValue: dice },
        { provide: ToastService, useValue: toast },
        { provide: AuthService, useValue: { user$ } },
      ],
    });
    service = TestBed.inject(CheckRollService);
  }

  it('steps the modifier, which a roll uses once and then resets', () => {
    setup(4);
    service.step(1);
    service.step(1);
    expect(service.modifier()).toBe(2);
    service.rollAttribute('Mut', 12);
    expect(service.modifier()).toBe(0);
    expect(service.lastRoll()!.name).toBe('Mut');
  });

  it('hands the modifier to the dice service as it is (+N is easier there)', () => {
    setup(4);
    service.setModifier(3);
    service.rollAttribute('Mut', 12);
    expect(dice.attributeCheck).toHaveBeenCalledWith(12, 3, 'Mut');
    service.setModifier(3);
    service.rollSkill('Mechanik', [15, 15, 15], 23);
    expect(dice.skillCheck).toHaveBeenCalledWith(15, 15, 15, 23, 3, 'Mechanik');
  });

  it('says what a successful talent check left', () => {
    setup(4);
    service.setModifier(3);
    const result = service.rollSkill('Mechanik', [15, 15, 15], 23)!;
    expect(result.success).toBeTrue();
    expect(result.title).toBe('Mechanik +3');
    expect(result.outcome).toBe('Gelungen, 14 TaP* übrig');
    expect(toast.show).toHaveBeenCalledWith('Mechanik +3 · 4 · 12 · 9 · Gelungen, 14 TaP* übrig');
  });

  it('says when a talent check failed, without a modifier part at 0', () => {
    setup(4);
    dice.skillCheck.and.returnValue(outcome({ dice: [20, 18, 3], result: -4, success: false }));
    expect(service.rollSkill('Mechanik', [15, 15, 15], 2)!.success).toBeFalse();
    expect(toast.show).toHaveBeenCalledWith('Mechanik · 20 · 18 · 3 · Misslungen');
  });

  it('names the points FP in edition 5', () => {
    setup(5);
    dice.skillCheck.and.returnValue(outcome({ dice: [10, 10, 10], result: 0 }));
    service.rollSkill('Mechanik', [12, 12, 12], 4);
    expect(toast.show).toHaveBeenCalledWith('Mechanik · 10 · 10 · 10 · Gelungen, 0 FP übrig');
  });

  it('says Meisterlich and Patzer as the roll history does', () => {
    setup(4);
    dice.skillCheck.and.returnValue(outcome({ dice: [20, 20, 3], result: 5, special: -1, success: false }));
    service.rollSkill('Mechanik', [15, 15, 15], 23);
    expect(toast.show).toHaveBeenCalledWith('Mechanik · 20 · 20 · 3 · Patzer');
    dice.attributeCheck.and.returnValue(outcome({ dice: [1], result: -3, special: 1, success: true }));
    service.rollAttribute('Mut', 2);
    expect(toast.show).toHaveBeenCalledWith('Mut · 1 · Meisterlich');
  });

  it('makes one check harder on top of the modifier, and hands back what it left', () => {
    setup(4);
    service.setModifier(3);
    const result = service.rollSkill('Mechanik', [15, 15, 15], 23, 8)!;
    expect(dice.skillCheck).toHaveBeenCalledWith(15, 15, 15, 23, -5, 'Mechanik');
    expect(result.title).toBe('Mechanik −5');
    expect(result.points).toBe(14);
    expect(result.fumble).toBeFalse();
    dice.skillCheck.and.returnValue(outcome({ dice: [1, 1, 20], result: -6, special: 1, success: true }));
    expect(service.rollSkill('Mechanik', [9, 9, 9], 2)!.points).toBe(1);
    dice.skillCheck.and.returnValue(outcome({ dice: [20, 20, 3], result: 5, special: -1, success: false }));
    const fumble = service.rollSkill('Mechanik', [15, 15, 15], 23)!;
    expect([fumble.fumble, fumble.points]).toEqual([true, 0]);
  });

  it('writes a negative modifier with a minus sign', () => {
    setup(4);
    service.setModifier(-2);
    dice.attributeCheck.and.returnValue(outcome({ dice: [14], result: -4, success: false }));
    service.rollAttribute('Mut', 12);
    expect(toast.show).toHaveBeenCalledWith('Mut −2 · 14 · Misslungen');
  });

  it('keeps the modifier and says so when the roll could not be made', () => {
    setup(4);
    spyOn(console, 'error');
    service.setModifier(3);
    dice.skillCheck.and.throwError('The rules have not loaded yet');
    expect(service.rollSkill('Mechanik', [15, 15, 15], 23)).toBeNull();
    expect(service.modifier()).toBe(3);
    expect(toast.show).toHaveBeenCalledWith('Würfeln hat nicht geklappt.');
  });

  it('says so when a rolled result could not be saved', async () => {
    setup(4);
    dice.attributeCheck.and.returnValue(outcome({ saved: Promise.resolve(false) }));
    service.rollAttribute('Mut', 12);
    await Promise.resolve();
    await Promise.resolve();
    expect(toast.show).toHaveBeenCalledWith('Der Wurf wurde nicht gespeichert.');
  });

  it('forgets the modifier and the last roll when the user changes', () => {
    setup(4);
    service.setModifier(3);
    service.rollAttribute('Mut', 12);
    service.setModifier(2);
    user$.next({ id: 'u2' });
    expect(service.modifier()).toBe(0);
    expect(service.lastRoll()).toBeNull();
  });
});
