import { Component, EventEmitter, Input, OnInit, Output, ChangeDetectionStrategy, inject } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup } from '@angular/forms';

import type { PopoverChild } from '../../../shared';
import type { AddableRule } from '../../models';
import { RulesService } from '../../services/rules.service';



@Component({
  selector: 'app-edit-rule',
  templateUrl: './edit-rule.component.html',
  styleUrl: './edit-rule.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class EditRuleComponent implements OnInit, PopoverChild {
  private rulesService = inject(RulesService);

  @Input() props: AddableRule;
  @Output() dismissPopover = new EventEmitter<boolean>;
  addableRuleTypes: Record<string, Record<string, string>>;
  fieldTypeMap = {
    'string': '',
    'number': 0,
    'boolean': false,
  };
  ruleForm = new UntypedFormGroup({
    name: new UntypedFormControl(''),
    rules: new UntypedFormControl(''),
    type: new UntypedFormControl(''),
  });
  ruleTypes = RulesService.ruleTypes;
  saving = false;
  error = '';


  async ngOnInit(): Promise<void> {
    this.addableRuleTypes = (await this.rulesService.getRulesConfig()).addableRuleTypes;
    if (this.props.id) {
      this.onTypeChanged(this.props.type);
      this.ruleForm.patchValue(this.props);
    }
  }


  hasField(field: string): boolean {
    return !!this.addableRuleTypes[this.ruleForm.value.type]?.[field];
  }


  onTypeChanged(type?: string) {
    Object.keys(this.ruleForm.controls).forEach((controlName) => {
      if (!['name', 'rules', 'type'].includes(controlName)) {
        this.ruleForm.removeControl(controlName);
      }
    });
    Object.entries(this.addableRuleTypes[type || this.ruleForm.value.type] ?? {}).forEach(([field, fieldType]) => {
      this.ruleForm.addControl(field, new UntypedFormControl(this.fieldTypeMap[fieldType]));
    });
  }


  async save(): Promise<void> {
    if (this.saving || this.ruleForm.invalid) return;
    this.saving = true;
    this.error = '';
    const rule = {
      ...this.props,
      ...this.ruleForm.value,
      name: this.ruleForm.value.name.trim(),
    };
    try {
      const result = await this.rulesService.store(rule, this.props.id);
      if (result.success) this.dismissPopover.emit(true);
      else this.error = 'Regel konnte nicht gespeichert werden.';
    } catch (error) {
      console.error('Saving rule failed', error);
      this.error = 'Regel konnte nicht gespeichert werden.';
    } finally {
      this.saving = false;
    }
  }
}
