import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { FocusOnInitDirective } from './focus-on-init.directive';

@Component({
  imports: [FocusOnInitDirective],
  template: `<input [type]="type" appFocusOnInit [value]="value" />`,
})
class HostComponent {
  type = 'text';
  value: string | number = 'Ork';
}

describe('FocusOnInitDirective', () => {
  async function show(type: string, value: string | number): Promise<HTMLInputElement> {
    const fixture = TestBed.createComponent(HostComponent);
    Object.assign(fixture.componentInstance, { type, value });
    document.body.append(fixture.nativeElement);
    fixture.detectChanges();
    await fixture.whenStable();
    const input: HTMLInputElement = fixture.nativeElement.querySelector('input');
    fixture.nativeElement.remove();
    return input;
  }

  it('focuses the field and selects its bound value, so typing replaces it', async () => {
    const focused = jasmine.createSpy('focus');
    document.addEventListener('focusin', focused);
    const input = await show('text', 'Ork');
    document.removeEventListener('focusin', focused);
    expect(focused).toHaveBeenCalled();
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 3]);
  });

  it('also selects a number field, which has no selection range', async () => {
    const select = spyOn(HTMLInputElement.prototype, 'select').and.callThrough();
    const input = await show('number', 14);
    expect(select).toHaveBeenCalled();
    expect(input.value).toBe('14');
  });
});
