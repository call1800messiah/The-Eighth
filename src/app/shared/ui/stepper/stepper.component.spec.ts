import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UiStepperComponent } from './stepper.component';

describe('UiStepperComponent', () => {
  let fixture: ComponentFixture<UiStepperComponent>;
  let values: number[];
  const el = () => fixture.nativeElement as HTMLElement;
  const button = (label: string) => el().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)!;

  function render(inputs: Record<string, unknown>) {
    fixture = TestBed.createComponent(UiStepperComponent);
    values = [];
    fixture.componentInstance.valueChange.subscribe(value => values.push(value));
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
  }

  it('steps the value down and up', () => {
    render({ value: 0, label: 'Modifikator' });
    button('Modifikator verringern').click();
    button('Modifikator erhöhen').click();
    expect(values).toEqual([-1, 1]);
    expect(button('Modifikator erhöhen').classList).toContain('te-step');
  });

  it('stops at its bounds', () => {
    render({ value: 0, label: 'TP', min: 0, max: 0 });
    expect(button('TP verringern').disabled).toBeTrue();
    expect(button('TP erhöhen').disabled).toBeTrue();
  });

  it('writes a signed value with a plus or a minus sign', () => {
    render({ value: 3, label: 'Modifikator', signed: true });
    expect(el().querySelector('.ui-stepper__value')!.textContent!.trim()).toBe('+3');
    fixture.componentRef.setInput('value', -2);
    fixture.detectChanges();
    expect(el().querySelector('.ui-stepper__value')!.textContent!.trim()).toBe('−2');
    fixture.componentRef.setInput('value', 0);
    fixture.detectChanges();
    expect(el().querySelector('.ui-stepper__value')!.textContent!.trim()).toBe('0');
  });
});
