import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import { Subscription } from 'rxjs';

import type { Enemy } from '../../../enemies/models/enemy';
import { EnemyService } from '../../../enemies/services/enemy.service';
import { PopoverChild } from '../../../shared/models/popover-child';
import { CombatService } from '../../services/combat.service';

/** add_enemy_combatants() refuses more than this. */
export const MAX_ENEMY_COUNT = 50;

export interface EnemyGroup {
  category: string;
  /** Each base followed by its variants. */
  enemies: Enemy[];
}

const NO_CATEGORY = 'Ohne Kategorie';

/** The GM picks a library enemy and how many of it join the running fight. */
@Component({
  selector: 'app-add-enemies',
  templateUrl: './add-enemies.component.html',
  styleUrls: ['./add-enemies.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class AddEnemiesComponent implements OnInit, OnDestroy, PopoverChild {
  private combat = inject(CombatService);
  private enemyService = inject(EnemyService);
  private subscription?: Subscription;

  @Input() props: any;
  @Output() dismissPopover = new EventEmitter<boolean>();

  readonly maxCount = MAX_ENEMY_COUNT;
  readonly form = new FormGroup({
    search: new FormControl('', { nonNullable: true }),
    count: new FormControl<number | null>(1, [Validators.required, Validators.min(1), Validators.max(MAX_ENEMY_COUNT), Validators.pattern(/^\d+$/)]),
    rollInitiative: new FormControl(true, { nonNullable: true }),
  });

  private enemies: Enemy[] = [];
  selected: Enemy | null = null;
  groups: EnemyGroup[] = [];
  failed = false;
  saving = false;

  ngOnInit(): void {
    this.subscription = this.enemyService.getEnemies().subscribe(enemies => {
      this.enemies = enemies;
      if (this.selected && !enemies.some(enemy => enemy.id === this.selected!.id)) this.selected = null;
      this.updateGroups();
    });
    this.subscription.add(this.form.controls.search.valueChanges.subscribe(() => this.updateGroups()));
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  get canSubmit(): boolean {
    return !!this.selected && this.form.valid && !this.saving;
  }

  select(enemy: Enemy) {
    this.selected = enemy;
    this.failed = false;
  }

  async submit() {
    if (!this.canSubmit || !this.selected) return;
    this.saving = true;
    this.failed = false;
    const { count, rollInitiative } = this.form.getRawValue();
    let success = false;
    try {
      success = await this.combat.addEnemies(this.selected, Number(count), rollInitiative);
    } catch (error) {
      console.error(error);
    } finally {
      this.saving = false;
    }
    if (success) {
      this.dismissPopover.emit(true);
    } else {
      this.failed = true;
    }
  }

  private updateGroups() {
    const term = this.form.controls.search.value.trim().toLowerCase();
    const bases = this.enemies.filter(enemy => !enemy.parentId && enemy.status === 'published');
    const byCategory = new Map<string, Enemy[]>();
    for (const base of bases) {
      const entries = [base, ...base.variants.filter(variant => variant.status === 'published')]
        .filter(enemy => !term || enemy.name.toLowerCase().includes(term));
      if (!entries.length) continue;
      const category = base.category || NO_CATEGORY;
      byCategory.set(category, [...(byCategory.get(category) ?? []), ...entries]);
    }
    this.groups = [...byCategory.entries()]
      .map(([category, enemies]) => ({ category, enemies }))
      .sort((a, b) => (a.category === NO_CATEGORY ? 1 : 0) - (b.category === NO_CATEGORY ? 1 : 0)
        || a.category.localeCompare(b.category, 'de'));
  }
}
