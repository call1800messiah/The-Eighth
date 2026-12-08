import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { AbstractControl, UntypedFormArray, UntypedFormControl, UntypedFormGroup } from '@angular/forms';
import { faPlus, faTrash } from '@fortawesome/free-solid-svg-icons';
import type { EnemySchema, FieldDef } from '@the-eighth/stat-blocks';

import { RuleChoices, addGroupItem } from '../../../enemies/services/stat-form';

/**
 * The inputs of a stat block, generated from the game system's schema.
 * Shared by the enemy library and the per-combatant stat editor; the parent
 * owns the form (`buildStatsForm`) and turns it back into stats.
 */
@Component({
  selector: 'app-stat-fields',
  templateUrl: './stat-fields.component.html',
  styleUrls: ['./stat-fields.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class StatFieldsComponent {
  @Input() schema: EnemySchema;
  /** The group built by `buildStatsForm`. */
  @Input() form: UntypedFormGroup;
  @Input() ruleChoices: RuleChoices = {};
  /** Prefix for the input ids, so two forms on a page do not clash. */
  @Input() idPrefix = 'stat';

  faPlus = faPlus;
  faTrash = faTrash;

  control(group: AbstractControl, key: string): UntypedFormControl {
    return group.get(key) as UntypedFormControl;
  }

  items(field: FieldDef): UntypedFormGroup[] {
    return (this.form.get(field.key) as UntypedFormArray).controls as UntypedFormGroup[];
  }

  scalarFields(fields: FieldDef[]): FieldDef[] {
    return fields.filter((f) => f.type !== 'group');
  }

  addItem(field: FieldDef): void {
    addGroupItem(field, this.form.get(field.key) as UntypedFormArray);
  }

  removeItem(field: FieldDef, index: number): void {
    (this.form.get(field.key) as UntypedFormArray).removeAt(index);
  }

  inputId(...parts: (string | number)[]): string {
    return [this.idPrefix, ...parts].join('-');
  }
}
