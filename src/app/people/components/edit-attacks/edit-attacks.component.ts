import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { UntypedFormArray, UntypedFormGroup } from '@angular/forms';
import { EnemySchema, Stats, validateStats } from '@the-eighth/stat-blocks';
import type { PopoverChild } from '../../../shared';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { addGroupItem, buildStatsForm, errorLabel, formToStats, germanMessage } from '../../../shared/utils/stat-form';
import type { Person } from '../../models';
import { PeopleService } from '../../services/people.service';

/** Edits the attacks of a person's combat stats; every other stat stays as it is. */
@Component({
  selector: 'app-edit-attacks',
  templateUrl: './edit-attacks.component.html',
  styleUrls: ['./edit-attacks.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class EditAttacksComponent implements OnInit, PopoverChild {
  private peopleService = inject(PeopleService);
  private schemas = inject(EnemySchemaService);
  private cdr = inject(ChangeDetectorRef);

  @Input() props: Person;
  @Output() dismissPopover = new EventEmitter<boolean>();

  errors: { label: string; message: string }[] = [];
  form: UntypedFormGroup;
  loaded = false;
  saving = false;
  /** The schema reduced to its attacks group; null when the game system has no stat block. */
  attacksSchema: EnemySchema | null = null;

  async ngOnInit(): Promise<void> {
    const schema = await this.schemas.getSchema();
    if (schema) {
      this.attacksSchema = { ...schema, fields: schema.fields.filter((f) => f.key === 'attacks') };
      this.form = buildStatsForm(this.attacksSchema, this.props.combatStats ?? {});
    }
    this.loaded = true;
    this.cdr.markForCheck();
  }

  get attacks(): UntypedFormArray {
    return this.form.get('attacks') as UntypedFormArray;
  }

  add(): void {
    addGroupItem(this.attacksSchema.fields[0], this.attacks);
  }

  async save(): Promise<void> {
    if (!this.attacksSchema || this.form.invalid || this.saving) return;
    const current: Stats | null = this.props.combatStats ?? null;
    const edited = formToStats(this.attacksSchema, this.form.getRawValue(), current ?? {}, {});
    const result = validateStats(this.attacksSchema, edited);
    this.errors = result.errors.map((error) => ({ label: errorLabel(this.attacksSchema, error), message: germanMessage(error.message) }));
    if (this.errors.length) return;
    this.saving = true;
    const attacks = Array.isArray(edited['attacks']) ? edited['attacks'] as Stats[] : [];
    const success = await this.peopleService.updateAttacks(this.props.id, current, attacks);
    this.saving = false;
    if (!success) {
      this.errors = [{ label: '', message: 'Speichern ist fehlgeschlagen.' }];
      this.cdr.markForCheck();
      return;
    }
    this.dismissPopover.emit(true);
  }
}
