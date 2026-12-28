import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { UntypedFormGroup } from '@angular/forms';
import { Subscription, combineLatest } from 'rxjs';
import { EnemySchema, validateStats } from '@the-eighth/stat-blocks';

import { SharedModule } from '../../../shared/shared.module';
import type { PopoverChild } from '../../../shared';
import type { RuleChoice } from '../../../enemies/models/enemy';
import { EnemyService } from '../../../enemies/services/enemy.service';
import { RuleChoices, buildStatsForm, errorLabel, formToStats, germanMessage } from '../../../shared/utils/stat-form';
import type { Combatant } from '../../models/combatant';
import { CombatService } from '../../services/combat.service';

/**
 * Edits the stat block copy of one combatant ("this one has a crossbow").
 * Only the combatant's copy changes; the library enemy is never written.
 */
@Component({
  selector: 'app-edit-combatant-stats',
  templateUrl: './edit-combatant-stats.component.html',
  styleUrls: ['./edit-combatant-stats.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [SharedModule],
})
export class EditCombatantStatsComponent implements OnInit, OnDestroy, PopoverChild {
  private combatService = inject(CombatService);
  private enemyService = inject(EnemyService);
  private cdr = inject(ChangeDetectorRef);

  @Input() props: Combatant;
  @Output() dismissPopover = new EventEmitter<boolean>();

  errors: { label: string; message: string }[] = [];
  form: UntypedFormGroup;
  loaded = false;
  ruleChoices: RuleChoices = {};
  saving = false;
  schema: EnemySchema | null = null;
  private subscription = new Subscription();


  async ngOnInit(): Promise<void> {
    this.schema = await this.enemyService.getSchema();
    this.form = buildStatsForm(this.schema ?? { fields: [] }, this.props.stats ?? {});

    const ruleFields = (this.schema?.fields ?? []).filter((f) => f.type === 'rule_refs' && f.category);
    if (ruleFields.length) {
      this.subscription.add(combineLatest(ruleFields.map((f) => this.enemyService.getRuleChoices(f.category)))
        .subscribe((choices) => {
          this.ruleChoices = Object.fromEntries(ruleFields.map((f, i) => [f.key, choices[i] as RuleChoice[]]));
          this.cdr.markForCheck();
        }));
    }
    this.loaded = true;
    this.cdr.markForCheck();
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }


  async save(): Promise<void> {
    if (!this.schema || this.form.invalid || this.saving) return;
    const edited = formToStats(this.schema, this.form.getRawValue(), this.props.stats ?? {}, this.ruleChoices);
    const result = validateStats(this.schema, edited);
    this.errors = result.errors.map((error) => ({ label: errorLabel(this.schema, error), message: germanMessage(error.message) }));
    if (this.errors.length) return;

    this.saving = true;
    const success = await this.combatService.updateStats(this.props.id, edited);
    this.saving = false;
    if (!success) {
      this.errors = [{ label: '', message: 'Speichern ist fehlgeschlagen.' }];
      this.cdr.markForCheck();
      return;
    }
    this.dismissPopover.emit(true);
  }
}
