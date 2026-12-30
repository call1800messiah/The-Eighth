import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';

import type { PopoverChild } from '../../../shared';
import type { AddableRule } from '../../models';
import { RulesService } from '../../services/rules.service';

interface RuleField {
  key: string;
  label: string;
}

/** Two in a row where there is room; the order of the form. */
const SHORT_FIELDS: readonly RuleField[] = [
  { key: 'category', label: 'Kategorie / Merkmal' },
  { key: 'modifier', label: 'Aufschlag (z. B. MR)' },
  { key: 'increaseFactor', label: 'Steigerung' },
  { key: 'encumbrance', label: 'Behinderung' },
  { key: 'castingTime', label: 'Zauber- / Liturgiedauer' },
  { key: 'cost', label: 'Kosten' },
  { key: 'range', label: 'Reichweite' },
  { key: 'target', label: 'Ziel' },
  { key: 'duration', label: 'Wirkungsdauer' },
  { key: 'level', label: 'Grad' },
  { key: 'prevalence', label: 'Verbreitung' },
];

const LONG_FIELDS: readonly RuleField[] = [
  { key: 'requirements', label: 'Voraussetzungen' },
  { key: 'alternatives', label: 'Ausweichtalente' },
  { key: 'applications', label: 'Anwendungsgebiete' },
  { key: 'specializations', label: 'Spezialisierungen' },
  { key: 'combatTechniques', label: 'Kampftechniken (nur Kampfsonderfertigkeiten)' },
];

const TEXT_FIELDS: readonly RuleField[] = [
  { key: 'rules', label: 'Regeln' },
  { key: 'description', label: 'Beschreibung' },
  { key: 'variants', label: 'Varianten / Zaubererweiterungen' },
  { key: 'reversalis', label: 'Reversalis' },
];

/** Every rule has these, whatever its type. */
const COMMON = ['name', 'rules', 'type'];

const EMPTY: Record<string, unknown> = { string: '', number: 0, boolean: false };

/** A rule's fields in the panel; which ones there are follows the type and the game system. */
@Component({
  selector: 'app-edit-rule',
  templateUrl: './edit-rule.component.html',
  styleUrl: './edit-rule.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class EditRuleComponent implements OnInit, PopoverChild {
  private readonly rulesService = inject(RulesService);

  @Input() props: AddableRule;
  @Output() dismissPopover = new EventEmitter<boolean>();

  /** The types of the game system with their fields; null until loaded. */
  protected readonly addableRuleTypes = signal<Record<string, Record<string, string>> | null>(null);
  protected readonly typeOptions = computed(() => Object.keys(this.addableRuleTypes() ?? {})
    .map(type => ({ type, label: RulesService.ruleTypes[type].label as string })));
  private readonly type = signal('');
  private readonly fields = computed(() => this.addableRuleTypes()?.[this.type()] ?? {});
  protected readonly shortFields = computed(() => SHORT_FIELDS.filter(({ key }) => this.has(key)));
  protected readonly longFields = computed(() => LONG_FIELDS.filter(({ key }) => this.has(key)));
  protected readonly textFields = computed(() => TEXT_FIELDS.filter(({ key }) => key === 'rules' || this.has(key)));
  protected readonly usages = Object.entries(RulesService.featUsageTypes);

  readonly ruleForm = new UntypedFormGroup({
    // Not only spaces: they are trimmed away.
    name: new UntypedFormControl('', [Validators.required, Validators.pattern(/\S/)]),
    rules: new UntypedFormControl(''),
    type: new UntypedFormControl('', Validators.required),
  });
  protected readonly saving = signal(false);
  readonly error = signal('');

  async ngOnInit(): Promise<void> {
    const { addableRuleTypes } = await this.rulesService.getRulesConfig();
    if (this.props?.id) this.setType(this.props.type, addableRuleTypes);
    this.addableRuleTypes.set(addableRuleTypes);
    if (this.props?.id) this.ruleForm.patchValue(this.props);
  }

  protected has(field: string): boolean {
    return field in this.fields();
  }

  onTypeChanged(): void {
    this.setType(this.ruleForm.value.type, this.addableRuleTypes() ?? {});
  }

  /** What both types have keeps what was typed. */
  private setType(type: string, types: Record<string, Record<string, string>>): void {
    const fields = types[type] ?? {};
    for (const name of Object.keys(this.ruleForm.controls)) {
      if (!COMMON.includes(name) && !(name in fields)) this.ruleForm.removeControl(name);
    }
    for (const [field, fieldType] of Object.entries(fields)) {
      if (!this.ruleForm.contains(field)) this.ruleForm.addControl(field, new UntypedFormControl(EMPTY[fieldType]));
    }
    this.type.set(type);
  }

  async save(): Promise<void> {
    if (this.saving() || this.ruleForm.invalid) return;
    this.saving.set(true);
    this.error.set('');
    const rule = {
      ...this.props,
      ...this.ruleForm.value,
      name: this.ruleForm.value.name.trim(),
    };
    try {
      const result = await this.rulesService.store(rule, this.props?.id);
      if (result.success) this.dismissPopover.emit(true);
      else this.error.set('Die Regel wurde nicht gespeichert.');
    } catch (error) {
      console.error('Saving rule failed', error);
      this.error.set('Die Regel wurde nicht gespeichert.');
    } finally {
      this.saving.set(false);
    }
  }
}
