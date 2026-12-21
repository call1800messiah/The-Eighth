import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UiValueButtonComponent } from './value-button.component';

describe('UiValueButtonComponent', () => {
  let fixture: ComponentFixture<UiValueButtonComponent>;
  const button = () => fixture.nativeElement.querySelector('button') as HTMLButtonElement;

  function render(inputs: Record<string, unknown>) {
    fixture = TestBed.createComponent(UiValueButtonComponent);
    for (const [key, value] of Object.entries(inputs)) {
      fixture.componentRef.setInput(key, value);
    }
    fixture.detectChanges();
  }

  it('is a value button that says what it rolls', () => {
    render({ value: 23, label: 'Mechanik' });
    expect(button().classList).toContain('te-value');
    expect(button().getAttribute('aria-label')).toBe('Mechanik würfeln, Wert 23');
    expect(button().textContent!.trim()).toBe('23');
  });

  it('shows a value of 0 like any other', () => {
    render({ value: 0, label: 'Etikette' });
    expect(button().textContent!.trim()).toBe('0');
  });

  it('emits roll when tapped', () => {
    render({ value: 12, label: 'Mut' });
    let rolled = 0;
    fixture.componentInstance.roll.subscribe(() => rolled++);
    button().click();
    expect(rolled).toBe(1);
  });

  it('shows its caption above the value as a tile', () => {
    render({ value: 12, label: 'Mut', caption: 'MU', layout: 'tile' });
    expect(button().classList).toContain('ui-value--tile');
    expect(button().querySelector('.ui-value__caption')!.textContent).toBe('MU');
  });
});
