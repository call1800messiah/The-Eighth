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

  async function setup(edition: number | null) {
    dice = {
      edition,
      attributeCheck: jasmine.createSpy('attributeCheck').and.returnValue({ dice: [10], result: 2 }),
      skillCheck: jasmine.createSpy('skillCheck').and.returnValue({ dice: [4, 12, 9], result: 14 }),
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
    await Promise.resolve();
    await Promise.resolve();
  }

  it('steps the modifier, which a roll uses once and then resets', async () => {
    await setup(4);
    service.step(1);
    service.step(1);
    expect(service.modifier()).toBe(2);
    service.rollAttribute('Mut', 12);
    expect(service.modifier()).toBe(0);
    expect(service.lastRoll()!.name).toBe('Mut');
  });

  it('makes a check easier with +N: an attribute check gets -N', async () => {
    await setup(4);
    service.setModifier(3);
    service.rollAttribute('Mut', 12);
    expect(dice.attributeCheck).toHaveBeenCalledWith(12, -3, 'Mut');
  });

  it('passes -N to an edition 4 talent check', async () => {
    await setup(4);
    service.setModifier(3);
    service.rollSkill('Mechanik', [15, 15, 15], 23);
    expect(dice.skillCheck).toHaveBeenCalledWith(15, 15, 15, 23, -3, 'Mechanik');
  });

  it('passes +N to an edition 5 talent check', async () => {
    await setup(5);
    service.setModifier(3);
    service.rollSkill('Mechanik', [15, 15, 15], 12);
    expect(dice.skillCheck).toHaveBeenCalledWith(15, 15, 15, 12, 3, 'Mechanik');
  });

  it('says what a successful talent check left', async () => {
    await setup(4);
    service.setModifier(3);
    const result = service.rollSkill('Mechanik', [15, 15, 15], 23);
    expect(result.success).toBeTrue();
    expect(toast.show).toHaveBeenCalledWith('Mechanik +3 · 4 · 12 · 9 · Gelungen, 14 TaP* übrig');
  });

  it('says when a talent check failed, without a modifier part at 0', async () => {
    await setup(4);
    dice.skillCheck.and.returnValue({ dice: [20, 18, 3], result: -4 });
    const result = service.rollSkill('Mechanik', [15, 15, 15], 2);
    expect(result.success).toBeFalse();
    expect(toast.show).toHaveBeenCalledWith('Mechanik · 20 · 18 · 3 · Misslungen');
  });

  it('counts an edition 5 check with 0 points left as a success', async () => {
    await setup(5);
    dice.skillCheck.and.returnValue({ dice: [10, 10, 10], result: 0 });
    expect(service.rollSkill('Mechanik', [12, 12, 12], 4).success).toBeTrue();
    expect(toast.show).toHaveBeenCalledWith('Mechanik · 10 · 10 · 10 · Gelungen, 0 FP übrig');
  });

  it('writes a negative modifier with a minus sign', async () => {
    await setup(4);
    service.setModifier(-2);
    dice.attributeCheck.and.returnValue({ dice: [14], result: -4 });
    service.rollAttribute('Mut', 12);
    expect(toast.show).toHaveBeenCalledWith('Mut −2 · 14 · Misslungen');
  });

  it('keeps the modifier and says so when the roll could not be made', async () => {
    await setup(4);
    spyOn(console, 'error');
    service.setModifier(3);
    dice.skillCheck.and.throwError('rules not loaded');
    expect(service.rollSkill('Mechanik', [15, 15, 15], 23)).toBeNull();
    expect(service.modifier()).toBe(3);
    expect(toast.show).toHaveBeenCalledWith('Würfeln hat nicht geklappt.');
  });

  it('forgets the modifier and the last roll when the user changes', async () => {
    await setup(4);
    service.setModifier(3);
    service.rollAttribute('Mut', 12);
    service.setModifier(2);
    user$.next({ id: 'u2' });
    expect(service.modifier()).toBe(0);
    expect(service.lastRoll()).toBeNull();
  });

  it('rolls by the edition the dice service rolls by, read at roll time', async () => {
    await setup(4);
    dice.edition = 5;
    service.setModifier(3);
    service.rollSkill('Mechanik', [15, 15, 15], 12);
    expect(dice.skillCheck).toHaveBeenCalledWith(15, 15, 15, 12, 3, 'Mechanik');
  });

  it('does not roll before the rules have loaded, and keeps the modifier', async () => {
    await setup(null);
    service.setModifier(3);
    expect(service.rollSkill('Mechanik', [15, 15, 15], 12)).toBeNull();
    expect(dice.skillCheck).not.toHaveBeenCalled();
    expect(service.modifier()).toBe(3);
    expect(toast.show).toHaveBeenCalledWith('Würfeln hat nicht geklappt.');
  });

  it('reads an attribute 1 and 20 as the roll history does', async () => {
    await setup(4);
    dice.attributeCheck.and.returnValue({ dice: [1], result: -3 });
    expect(service.rollAttribute('Mut', 2)!.success).toBeTrue();
    expect(toast.show).toHaveBeenCalledWith('Mut · 1 · Meisterlich');
    dice.attributeCheck.and.returnValue({ dice: [20], result: 1 });
    expect(service.rollAttribute('Mut', 18)!.success).toBeFalse();
    expect(toast.show).toHaveBeenCalledWith('Mut · 20 · Patzer');
  });
});
