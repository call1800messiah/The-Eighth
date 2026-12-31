import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

import { UiTokenFieldComponent } from './token-field.component';

@Component({
  imports: [ReactiveFormsModule, UiTokenFieldComponent],
  template: `<ui-token-field inputId="t" unit="Zauber" newLabel="neues Merkmal" [multiple]="multiple" [suggestions]="suggestions" [formControl]="control" />`,
  changeDetection: ChangeDetectionStrategy.Eager,
})
class HostComponent {
  multiple = true;
  suggestions = [{ value: 'Eigenschaft', count: 7 }, { value: 'Einfluss', count: 6 }, { value: 'Eigenschaften', count: 1 }];
  control = new FormControl('Form, Heilung');
}

describe('UiTokenFieldComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let field: HTMLInputElement;
  const options = () => [...fixture.nativeElement.querySelectorAll('[role=option]')]
    .map((li: any) => [...li.children].map((part: any) => part.textContent.replace(/\s+/g, ' ').trim()).join(' '));
  const tags = () => [...fixture.nativeElement.querySelectorAll('.te-token__tag')].map((tag: any) => tag.textContent.trim());
  const type = (text: string) => {
    field.dispatchEvent(new Event('focus'));
    field.value = text;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const press = (key: string) => {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
    field.dispatchEvent(event);
    fixture.detectChanges();
    return event;
  };
  const leave = () => {
    field.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  };

  function setup(multiple = true, value = 'Form, Heilung') {
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.multiple = multiple;
    fixture.componentInstance.control.setValue(value);
    fixture.detectChanges();
    field = fixture.nativeElement.querySelector('input');
  }

  it('suggests values in use with counts, flags near-duplicates and offers a new one last', () => {
    setup();
    type('Ei');
    expect(options()).toEqual([
      'Eigenschaft 7 Zauber', 'Einfluss 6 Zauber', 'Eigenschaften ähnlich wie „Eigenschaft“ 1 Zauber', '„Ei“ als neues Merkmal anlegen',
    ]);
  });

  it('adds with Enter without submitting, and removes with Backspace', () => {
    setup();
    type('Einf');
    expect(press('Enter').defaultPrevented).toBeTrue();
    expect(fixture.componentInstance.control.value).toBe('Form, Heilung, Einfluss');
    expect(field.value).toBe('');
    press('Backspace');
    press('Backspace');
    expect(fixture.componentInstance.control.value).toBe('Form');
    expect(tags()).toEqual(['Form']);
  });

  it('picks nothing on Enter in an empty field', () => {
    setup();
    type('');
    press('Enter');
    expect(fixture.componentInstance.control.value).toBe('Form, Heilung');
    press('ArrowDown');
    press('Enter');
    expect(fixture.componentInstance.control.value).toBe('Form, Heilung, Eigenschaft');
  });

  it('makes a new value only through "anlegen"', () => {
    setup();
    type('Zeit');
    leave();
    expect(fixture.componentInstance.control.value).toBe('Form, Heilung');
    expect(fixture.componentInstance.control.invalid).toBeTrue();
    expect(fixture.nativeElement.querySelector('.te-error').textContent).toContain('„Zeit“ ist noch nicht übernommen');
    type('Zeit');
    fixture.nativeElement.querySelector('.te-sugg__new').click();
    fixture.detectChanges();
    expect(fixture.componentInstance.control.value).toBe('Form, Heilung, Zeit');
    expect(fixture.componentInstance.control.valid).toBeTrue();
  });

  it('takes a known value typed in full as it is written, without offering a new one', () => {
    setup();
    type('einfluss');
    expect(options()).toEqual(['Einfluss 6 Zauber']);
    leave();
    expect(fixture.componentInstance.control.value).toBe('Form, Heilung, Einfluss');
  });

  it('replaces the value of a single-valued field and keeps its commas', () => {
    setup(false, 'Allgemein, nur für Hochgeweihte');
    expect(tags()).toEqual(['Allgemein, nur für Hochgeweihte']);
    type('Einf');
    press('Enter');
    expect(fixture.componentInstance.control.value).toBe('Einfluss');
    expect(options()).toEqual([]);
  });

  it('leaves the control untouched until something is changed', () => {
    setup();
    type('');
    leave();
    expect(fixture.componentInstance.control.dirty).toBeFalse();
  });

  it('closes only its list on Escape', () => {
    setup();
    const outside = jasmine.createSpy('keydown');
    document.addEventListener('keydown', outside);
    document.body.appendChild(fixture.nativeElement);
    type('Ei');
    press('Escape');
    expect(options()).toEqual([]);
    expect(outside).not.toHaveBeenCalled();
    document.removeEventListener('keydown', outside);
  });
});
