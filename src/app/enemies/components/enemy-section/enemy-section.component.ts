import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import type { UntypedFormGroup } from '@angular/forms';
import { combineLatest, of } from 'rxjs';
import { map, switchMap } from 'rxjs/operators';
import { EnemySchema, overridesFrom, validateStats } from '@the-eighth/stat-blocks';

import { RuleChoices, buildStatsForm, errorLabel, formToStats, germanMessage } from '../../../shared/utils/stat-form';
import type { Enemy } from '../../models/enemy';
import { EnemySection, sectionStats } from '../../enemy-sections';
import { EnemyService } from '../../services/enemy.service';

/**
 * One section of an enemy's stat block, edited where it stands. A variant is
 * edited as its resolved values and stored as what differs from its base.
 */
@Component({
  selector: 'app-enemy-section',
  templateUrl: './enemy-section.component.html',
  styleUrl: './enemy-section.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class EnemySectionComponent {
  private readonly enemies = inject(EnemyService);

  readonly enemy = input.required<Enemy>();
  readonly section = input.required<EnemySection>();
  /** The whole schema: a variant's differences are worked out over all fields. */
  readonly schema = input.required<EnemySchema>();
  /** Another section is open; one at a time, because each save writes the whole stat block. */
  readonly locked = input(false);
  readonly editingChange = output<boolean>();

  protected readonly form = signal<UntypedFormGroup | null>(null);
  protected readonly errors = signal<{ label: string; message: string }[]>([]);
  protected readonly saving = signal(false);
  /** The enemy the form was built from; realtime updates do not change what is being edited. */
  private edited: Enemy | null = null;

  protected readonly stats = computed(() => sectionStats(this.section(), this.enemy().stats));
  protected readonly baseStats = computed(() => {
    const base = this.enemy().base;
    return base ? sectionStats(this.section(), base.stats) : undefined;
  });
  protected readonly empty = computed(() => !Object.keys(this.stats()).length && !Object.keys(this.baseStats() ?? {}).length);
  protected readonly ruleChoices = toSignal(toObservable(this.section).pipe(
    map(section => section.schema.fields.filter(field => field.type === 'rule_refs' && field.category)),
    switchMap(fields => fields.length
      ? combineLatest(fields.map(field => this.enemies.getRuleChoices(field.category))).pipe(
        map(choices => Object.fromEntries(fields.map((field, index) => [field.key, choices[index]])) as RuleChoices))
      : of({} as RuleChoices)),
  ), { initialValue: {} as RuleChoices });

  edit(): void {
    this.edited = this.enemy();
    this.errors.set([]);
    this.form.set(buildStatsForm(this.section().schema, this.edited.stats));
    this.editingChange.emit(true);
  }

  cancel(): void {
    this.edited = null;
    this.form.set(null);
    this.editingChange.emit(false);
  }

  async save(): Promise<void> {
    const form = this.form();
    const enemy = this.edited;
    if (!form || !enemy || form.invalid || this.saving()) return;
    const schema = this.schema();
    // Every field outside the section is kept from the original.
    const stats = formToStats(this.section().schema, form.getRawValue(), enemy.stats, this.ruleChoices());
    const { errors } = validateStats(schema, stats);
    this.errors.set(errors.map(error => ({ label: errorLabel(schema, error), message: germanMessage(error.message) })));
    if (errors.length) return;
    if (enemy.parentId && !enemy.base) {
      this.errors.set([{ label: 'Basis', message: 'ist noch nicht geladen' }]);
      return;
    }
    this.saving.set(true);
    const { success } = await this.enemies.store({
      name: enemy.name,
      category: enemy.category,
      stats: enemy.base ? overridesFrom(schema, enemy.base.stats, stats) : stats,
    }, enemy.id);
    this.saving.set(false);
    if (success) this.cancel();
    else this.errors.set([{ label: '', message: 'Speichern ist fehlgeschlagen.' }]);
  }
}
