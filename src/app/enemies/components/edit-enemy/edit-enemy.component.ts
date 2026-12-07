import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { AbstractControl, UntypedFormArray, UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription, combineLatest, of } from 'rxjs';
import { faPlus, faTrash } from '@fortawesome/free-solid-svg-icons';
import { EnemySchema, FieldDef, FieldError, Stats, overridesFrom, validateStats } from '@the-eighth/stat-blocks';

import type { Enemy, RuleChoice } from '../../models/enemy';
import type { PopoverChild } from '../../../shared';
import { EnemyService } from '../../services/enemy.service';
import { RuleChoices, addGroupItem, buildStatsForm, formToStats } from '../../services/stat-form';

export interface EditEnemyProps {
  /** The enemy to edit; absent to create one. */
  enemy?: Enemy;
  /** Create a variant of this base. */
  base?: Enemy;
}

/**
 * Creates or edits an enemy. The stat block form is generated from the
 * game system's schema. A variant is edited as its whole resolved stat block
 * and stored as only what differs from the base, so later corrections of the
 * base still reach it.
 */
@Component({
  selector: 'app-edit-enemy',
  templateUrl: './edit-enemy.component.html',
  styleUrls: ['./edit-enemy.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class EditEnemyComponent implements OnInit, OnDestroy, PopoverChild {
  private enemyService = inject(EnemyService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  @Input() props: EditEnemyProps;
  @Output() dismissPopover = new EventEmitter<boolean>();

  categories: string[] = [];
  errors: { label: string; message: string }[] = [];
  faPlus = faPlus;
  faTrash = faTrash;
  form: UntypedFormGroup;
  loaded = false;
  ruleChoices: RuleChoices = {};
  saving = false;
  schema: EnemySchema | null = null;
  private base?: Enemy;
  private original: Stats = {};
  private subscription = new Subscription();


  async ngOnInit(): Promise<void> {
    const enemy = this.props?.enemy;
    this.base = this.props?.base ?? undefined;
    this.schema = await this.enemyService.getSchema();
    if (enemy?.parentId) {
      this.subscription.add(this.enemyService.getEnemyById(enemy.parentId).subscribe((base) => {
        this.base = base && base !== 'error' ? base : undefined;
      }));
    }

    // A variant is edited whole: base and overrides merged.
    this.original = enemy ? enemy.stats : this.base ? this.base.stats : {};
    this.form = new UntypedFormGroup({
      name: new UntypedFormControl(enemy?.name ?? '', Validators.required),
      category: new UntypedFormControl(enemy?.category ?? this.base?.category ?? ''),
      stats: buildStatsForm(this.schema ?? { fields: [] }, this.original),
    });

    const ruleFields = (this.schema?.fields ?? []).filter((f) => f.type === 'rule_refs' && f.category);
    this.subscription.add(combineLatest([
      this.enemyService.getEnemies(),
      ruleFields.length
        ? combineLatest(ruleFields.map((f) => this.enemyService.getRuleChoices(f.category)))
        : of([] as RuleChoice[][]),
    ]).subscribe(([enemies, choices]) => {
      this.categories = [...new Set(enemies.map((e) => e.category).filter(Boolean))].sort();
      this.ruleChoices = Object.fromEntries(ruleFields.map((f, i) => [f.key, choices[i]]));
      this.cdr.markForCheck();
    }));

    this.loaded = true;
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }


  get isVariant(): boolean {
    return !!(this.base || this.props?.enemy?.parentId);
  }

  get statsForm(): UntypedFormGroup {
    return this.form.get('stats') as UntypedFormGroup;
  }

  control(group: AbstractControl, key: string): UntypedFormControl {
    return group.get(key) as UntypedFormControl;
  }

  items(field: FieldDef): UntypedFormGroup[] {
    return (this.statsForm.get(field.key) as UntypedFormArray).controls as UntypedFormGroup[];
  }

  scalarFields(fields: FieldDef[]): FieldDef[] {
    return fields.filter((f) => f.type !== 'group');
  }

  addItem(field: FieldDef): void {
    addGroupItem(field, this.statsForm.get(field.key) as UntypedFormArray);
  }

  removeItem(field: FieldDef, index: number): void {
    (this.statsForm.get(field.key) as UntypedFormArray).removeAt(index);
  }

  inputId(...parts: (string | number)[]): string {
    return ['enemy', ...parts].join('-');
  }


  async save(): Promise<void> {
    if (!this.schema || this.form.invalid || this.saving) return;
    const edited = formToStats(this.schema, this.statsForm.getRawValue(), this.original, this.ruleChoices);
    const result = validateStats(this.schema, edited);
    this.errors = result.errors.map((error) => ({ label: this.labelOf(error), message: germanMessage(error.message) }));
    if (this.errors.length) return;

    const enemy = this.props?.enemy;
    const parentId = enemy ? enemy.parentId : this.base?.id ?? null;
    if (parentId && !this.base) {
      this.errors = [{ label: 'Basis', message: 'ist noch nicht geladen' }];
      return;
    }
    const stats = parentId ? overridesFrom(this.schema, this.base.ownStats, edited) : edited;

    this.saving = true;
    const { name, category } = this.form.value;
    const { success, id } = await this.enemyService.store({ name, category, parentId, stats }, enemy?.id);
    this.saving = false;
    if (!success) {
      this.errors = [{ label: '', message: 'Speichern ist fehlgeschlagen.' }];
      this.cdr.markForCheck();
      return;
    }
    this.dismissPopover.emit(true);
    if (!enemy && id) {
      this.router.navigate(['/enemies', id]);
    }
  }


  /** `attacks[1].tp` → `Angriffe 2: TP`. */
  private labelOf(error: FieldError): string {
    const [, key, index, inner] = /^([^.[]+)(?:\[(\d+)\])?(?:\.(.+))?$/.exec(error.path) ?? [];
    const field = this.schema.fields.find((f) => f.key === key);
    const label = field?.label ?? key ?? '';
    const innerField = field?.fields?.find((f) => f.key === inner);
    const innerLabel = innerField?.label ?? inner;
    return [label + (index !== undefined ? ` ${Number(index) + 1}` : ''), innerLabel].filter(Boolean).join(': ');
  }
}

/** The validator speaks English (it also answers Claude); the form speaks German. */
export function germanMessage(message: string): string {
  const oneOf = /^must be one of (.*)$/.exec(message);
  if (oneOf) return `muss eins von ${oneOf[1]} sein`;
  const known: Record<string, string> = {
    'is required': 'fehlt',
    'is not unique': 'ist doppelt',
    'must be a number': 'muss eine Zahl sein',
    'must be text': 'muss Text sein',
    'must be a list': 'muss eine Liste sein',
    'must be an object': 'hat die falsche Form',
    'must be { ruleId?, name }': 'hat die falsche Form',
  };
  if (message.startsWith('must be a dice expression')) return 'ist kein Würfelausdruck (z.B. 1W6+3)';
  return known[message] ?? message;
}
