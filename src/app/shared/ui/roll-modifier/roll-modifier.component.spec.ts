import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { UiRollModifierComponent } from './roll-modifier.component';
import { CheckRollService } from '../../services/check-roll.service';

describe('UiRollModifierComponent', () => {
  it('shows the shared modifier and steps it', () => {
    const modifier = signal(3);
    const rolls = { modifier, step: jasmine.createSpy('step').and.callFake((d: number) => modifier.update(v => v + d)) };
    TestBed.configureTestingModule({ providers: [{ provide: CheckRollService, useValue: rolls }] });
    const fixture = TestBed.createComponent(UiRollModifierComponent);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.ui-stepper__value')!.textContent!.trim()).toBe('+3');
    expect(el.textContent).toContain('gilt für den nächsten Wurf');
    el.querySelector<HTMLButtonElement>('button[aria-label="Modifikator erhöhen"]')!.click();
    fixture.detectChanges();
    expect(rolls.step).toHaveBeenCalledWith(1);
    expect(el.querySelector('.ui-stepper__value')!.textContent!.trim()).toBe('+4');
  });
});
