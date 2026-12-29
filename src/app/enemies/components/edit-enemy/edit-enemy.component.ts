import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { Subscription, combineLatest, of } from 'rxjs';
import { EnemySchema, FieldError, Stats, overridesFrom, validateStats } from '@the-eighth/stat-blocks';

import type { Enemy, RuleChoice } from '../../models/enemy';
import type { PopoverChild } from '../../../shared';
import { EnemyService } from '../../services/enemy.service';
import { RuleChoices, buildStatsForm, errorLabel, formToStats, germanMessage } from '../../../shared/utils/stat-form';

export interface EditEnemyProps {
  /** Create a variant of this base. */
  base?: Enemy;
}

/**
 * Creates an enemy or a variant; an existing one is edited on its page. The
 * form is generated from the game system's schema. A variant starts as a copy
 * of its base and is stored as only what differs from it, so later
 * corrections of the base still reach it.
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
  form: UntypedFormGroup;
  loaded = false;
  ruleChoices: RuleChoices = {};
  saving = false;
  schema: EnemySchema | null = null;
  private baseStats?: Stats;
  private original: Stats = {};
  private subscription = new Subscription();


  async ngOnInit(): Promise<void> {
    const base = this.props?.base;
    // Compare against the base that supplied the form's inherited values.
    // Comparing against a newer base would turn stale form values into overrides.
    this.baseStats = base?.ownStats;
    this.schema = await this.enemyService.getSchema();

    this.original = base?.stats ?? {};
    this.form = new UntypedFormGroup({
      name: new UntypedFormControl('', Validators.required),
      category: new UntypedFormControl(base?.category ?? ''),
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
    return !!this.props?.base;
  }

  get statsForm(): UntypedFormGroup {
    return this.form.get('stats') as UntypedFormGroup;
  }

  async save(): Promise<void> {
    if (!this.schema || this.form.invalid || this.saving) return;
    const edited = formToStats(this.schema, this.statsForm.getRawValue(), this.original, this.ruleChoices);
    const result = validateStats(this.schema, edited);
    this.errors = result.errors.map((error) => ({ label: errorLabel(this.schema, error), message: germanMessage(error.message) }));
    if (this.errors.length) return;

    const parentId = this.props?.base?.id ?? null;
    const stats = parentId ? overridesFrom(this.schema, this.baseStats, edited) : edited;

    this.saving = true;
    const { name, category } = this.form.value;
    const { success, id } = await this.enemyService.store({ name, category, parentId, stats });
    this.saving = false;
    if (!success) {
      this.errors = [{ label: '', message: 'Speichern ist fehlgeschlagen.' }];
      this.cdr.markForCheck();
      return;
    }
    this.dismissPopover.emit(true);
    if (id) {
      this.router.navigate(['/enemies', id]);
    }
  }
}
