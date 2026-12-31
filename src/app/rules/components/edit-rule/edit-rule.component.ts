import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';

import { LookupService } from '../../../core/services/lookup.service';
import { PanelService } from '../../../core/services/panel.service';
import type { PopoverChild } from '../../../shared';
import { countTokens } from '../../../shared/ui/token-field/tokens';
import type { AddableRule, Rules } from '../../models';
import { RulesService, type RuleUsage } from '../../services/rules.service';

interface RuleField {
  key: string;
  label: string;
}

/** Two in a row where there is room; the order of the form. */
const SHORT_FIELDS: readonly RuleField[] = [
  { key: 'modifier', label: 'Aufschlag (z. B. MR)' },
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

const CHECK_FIELDS = ['attributeOne', 'attributeTwo', 'attributeThree'];

/** These have several Merkmale; the others have one category. */
const WITH_TRAITS = ['spell', 'cantrip'];

const INCREASE_FACTORS = { 4: ['A*', 'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'], 5: ['A', 'B', 'C', 'D', 'E'] } as const;

/** Every rule has these, whatever its type. */
const COMMON = ['name', 'rules', 'type'];

const EMPTY: Record<string, unknown> = { string: '', number: 0, boolean: false };

const withStored = (options: readonly string[], stored: unknown): string[] =>
  typeof stored === 'string' && stored && !options.includes(stored) ? [...options, stored] : [...options];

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
  private readonly lookup = inject(LookupService);
  private readonly panel = inject(PanelService);
  private readonly rules = toSignal(this.rulesService.getDynamicRules(), { initialValue: [] as AddableRule[] });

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

  protected readonly checkFields = CHECK_FIELDS;
  private readonly config = signal<Rules | null>(null);
  private readonly stored = signal<Record<string, unknown>>({});
  /** Per field: the game system's attributes, and whatever else the rule holds, so that saving never drops it. */
  protected readonly attributeOptions = computed(() => {
    const codes = (this.config()?.allowedAttributes ?? []).filter(({ group }) => group === 'main')
      .map(({ shortCode }) => shortCode.toUpperCase());
    return CHECK_FIELDS.map(field => withStored(codes, this.stored()[field]));
  });
  protected readonly factorOptions = computed(() =>
    withStored(INCREASE_FACTORS[this.config()?.edition === 5 ? 5 : 4], this.stored()['increaseFactor']));

  protected readonly hasTraits = computed(() => WITH_TRAITS.includes(this.type()));
  protected readonly typeLabel = computed(() => RulesService.ruleTypes[this.type()]?.label ?? '');
  protected readonly categories = computed(() => countTokens(
    this.rules().filter(rule => rule.type === this.type()).map(rule => 'category' in rule ? rule.category : ''),
    this.hasTraits(),
  ));

  /** Null while unknown: then the rule cannot be deleted either. */
  protected readonly usage = signal<RuleUsage | null>(null);
  protected readonly usageText = computed(() => {
    const usage = this.usage();
    if (!usage?.used) return '';
    const parts = [
      usage.people && `${usage.people} ${usage.people === 1 ? 'Person' : 'Personen'}`,
      usage.enemies && `${usage.enemies} Gegner`,
      usage.combatants && `${usage.combatants} im Kampf`,
    ].filter(Boolean);
    return parts.length ? `Wird noch verwendet: ${parts.join(', ')}` : 'Wird noch verwendet';
  });
  protected readonly confirmingDelete = signal(false);

  readonly ruleForm = new UntypedFormGroup({
    // Not only spaces: they are trimmed away.
    name: new UntypedFormControl('', [Validators.required, Validators.pattern(/\S/)]),
    rules: new UntypedFormControl(''),
    type: new UntypedFormControl('', Validators.required),
  });
  protected readonly saving = signal(false);
  readonly error = signal('');

  async ngOnInit(): Promise<void> {
    if (this.props?.id) this.loadUsage(this.props.id);
    const config = await this.rulesService.getRulesConfig();
    const { addableRuleTypes } = config;
    this.config.set(config);
    if (this.props?.id) this.setType(this.props.type, addableRuleTypes);
    this.addableRuleTypes.set(addableRuleTypes);
    if (this.props?.id) {
      const rule: Record<string, unknown> = { ...this.props };
      // Older rules have them in lower case.
      for (const field of CHECK_FIELDS) {
        if (typeof rule[field] === 'string') rule[field] = (rule[field] as string).trim().toUpperCase();
      }
      this.stored.set(rule);
      this.ruleForm.patchValue(rule);
    }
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

  /** The first click asks, the second deletes. */
  async delete(): Promise<void> {
    const id = this.props?.id;
    if (!id || this.saving() || this.usage()?.used !== false) return;
    if (!this.confirmingDelete()) {
      this.confirmingDelete.set(true);
      return;
    }
    this.saving.set(true);
    this.error.set('');
    const result = await this.rulesService.delete(id);
    this.saving.set(false);
    this.confirmingDelete.set(false);
    if (result === 'deleted') {
      const current = this.lookup.current();
      if (current?.type === 'rule' && current.id === id) this.lookup.back();
      this.dismissPopover.emit(true);
      // The form returns to the rule it was opened from, which is gone.
      if (this.panel.rule()?.ruleId === id) this.panel.close();
      return;
    }
    if (result === 'used') await this.loadUsage(id);
    this.error.set(result === 'used' ? 'Die Regel wird inzwischen verwendet.' : 'Die Regel wurde nicht gelöscht.');
  }

  private async loadUsage(id: string): Promise<void> {
    this.usage.set(await this.rulesService.getUsage(id));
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
