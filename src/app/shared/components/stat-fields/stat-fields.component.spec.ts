import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule } from '@angular/forms';
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import type { EnemySchema } from '@the-eighth/stat-blocks';

import { StatFieldsComponent } from './stat-fields.component';
import { buildStatsForm } from '../../../enemies/services/stat-form';

// No markdown field, so the rich-text editor is not needed.
const schema = {
  fields: [
    { key: 'lep', label: 'LeP', type: 'number' },
    { key: 'ini', label: 'INI', type: 'dice' },
    {
      key: 'attacks', label: 'Angriffe', type: 'group', repeat: true,
      fields: [{ key: 'name', label: 'Name', type: 'text' }],
    },
  ],
} as unknown as EnemySchema;

describe('StatFieldsComponent', () => {
  let fixture: ComponentFixture<StatFieldsComponent>;
  let component: StatFieldsComponent;

  const el = (): HTMLElement => fixture.nativeElement;
  const click = (selector: string, index = 0) => {
    (el().querySelectorAll(selector)[index] as HTMLElement).click();
    fixture.detectChanges();
  };

  beforeEach(() => {
    TestBed.configureTestingModule({
      declarations: [StatFieldsComponent],
      imports: [CommonModule, ReactiveFormsModule, FontAwesomeModule],
    });
    fixture = TestBed.createComponent(StatFieldsComponent);
    component = fixture.componentInstance;
    component.schema = schema;
    component.form = buildStatsForm(schema, { lep: 30, attacks: [{ id: 'a1', name: 'Biss' }] });
    component.idPrefix = 'enemy';
    fixture.detectChanges();
  });

  it('renders a field with the id prefix and its value', () => {
    const input = el().querySelector('#enemy-lep') as HTMLInputElement;
    expect(input).toBeTruthy();
    expect(input.value).toBe('30');
    expect(el().querySelector('label[for="enemy-lep"]')!.textContent).toContain('LeP');
    expect(el().querySelector('#enemy-attacks-0-name')).toBeTruthy();
  });

  it('adds an item to a repeatable group', () => {
    click('.btn-text');
    expect(el().querySelectorAll('.group-item').length).toBe(2);
    expect(el().querySelector('#enemy-attacks-1-name')).toBeTruthy();
  });

  it('removes an item from a repeatable group', () => {
    click('.group-item .btn-icon');
    expect(el().querySelectorAll('.group-item').length).toBe(0);
  });

  it('shows the dice error for an invalid expression only', () => {
    expect(el().querySelector('.field-error')).toBeNull();
    component.form.get('ini')!.setValue('schnell');
    fixture.detectChanges();
    expect(el().querySelector('.field-error')!.textContent).toContain('Kein Würfelausdruck');
    component.form.get('ini')!.setValue('1W6+3');
    fixture.detectChanges();
    expect(el().querySelector('.field-error')).toBeNull();
  });
});
