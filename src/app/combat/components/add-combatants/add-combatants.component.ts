import { ChangeDetectionStrategy, Component, EventEmitter, Output, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import type { Enemy } from '../../../enemies/models/enemy';
import { EnemyService } from '../../../enemies/services/enemy.service';
import { isDead, type Person } from '../../../people/models/person';
import { PeopleService } from '../../../people/services/people.service';
import { UiAvatarComponent } from '../../../shared/ui/avatar/avatar.component';
import { UiStepperComponent } from '../../../shared/ui/stepper/stepper.component';
import type { Combatant } from '../../models/combatant';
import { CombatService } from '../../services/combat.service';

/** add_enemy_combatants() refuses more than this. */
export const MAX_ENEMY_COUNT = 50;

export interface AddCombatantsProps {
  /** Selected at the start ("In den Kampf" on an enemy's page). */
  enemyId?: string;
}

type Segment = 'enemies' | 'people' | 'free';

const NO_CATEGORY = 'Ohne Kategorie';

/** "Zum Kampf hinzufügen": library enemies, people or a free name (GM only). */
@Component({
  selector: 'app-add-combatants',
  imports: [UiAvatarComponent, UiStepperComponent],
  templateUrl: './add-combatants.component.html',
  styleUrl: './add-combatants.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddCombatantsComponent {
  private readonly combat = inject(CombatService);

  readonly props = input<AddCombatantsProps>({});
  @Output() readonly dismissPopover = new EventEmitter<boolean>();

  protected readonly maxCount = MAX_ENEMY_COUNT;
  private readonly enemies = toSignal(inject(EnemyService).getEnemies(), { initialValue: [] as Enemy[] });
  private readonly people = toSignal(inject(PeopleService).getPeople(), { initialValue: [] as Person[] });
  private readonly combatants = toSignal(this.combat.getCombatants(), { initialValue: [] as Combatant[] });
  private readonly schema = toSignal(inject(EnemySchemaService).schema$, { initialValue: 'loading' as const });

  /** No library without a stat block schema (tde5). */
  protected readonly hasLibrary = computed(() => this.schema() !== null);
  private readonly chosenSegment = signal<Segment>('enemies');
  protected readonly segment = computed<Segment>(() =>
    this.chosenSegment() === 'enemies' && !this.hasLibrary() ? 'people' : this.chosenSegment());

  protected readonly search = signal('');
  protected readonly enemyId = signal<string | null>(null);
  protected readonly count = signal(1);
  protected readonly rollInitiative = signal(true);
  protected readonly personIds = signal<ReadonlySet<string>>(new Set());
  protected readonly name = signal('');
  protected readonly saving = signal(false);
  protected readonly error = signal('');

  /** Published enemies by category, each base followed by its variants. */
  protected readonly groups = computed(() => {
    const groups = new Map<string, Enemy[]>();
    for (const base of this.enemies().filter(enemy => !enemy.parentId && enemy.status === 'published')) {
      const found = [base, ...base.variants.filter(variant => variant.status === 'published')].filter(enemy => this.matches(enemy.name));
      if (found.length) {
        const category = base.category || NO_CATEGORY;
        groups.set(category, [...(groups.get(category) ?? []), ...found]);
      }
    }
    return [...groups].map(([category, enemies]) => ({ category, enemies }))
      .sort((a, b) => Number(a.category === NO_CATEGORY) - Number(b.category === NO_CATEGORY) || a.category.localeCompare(b.category, 'de'));
  });

  protected readonly enemy = computed(() => this.enemies().find(enemy => enemy.id === this.enemyId()) ?? null);
  /** "INI 12+1W6 · LE 35 · RS 2 · GS 4", then the attacks. */
  protected readonly preview = computed(() => {
    const stats = this.enemy()?.stats;
    if (!stats) return null;
    const pick = (source: Record<string, unknown>, keys: [string, string][]) => keys
      .filter(([key]) => source[key] !== undefined && source[key] !== null && source[key] !== '')
      .map(([key, label]) => `${label} ${source[key]}`.trim()).join(' · ');
    const attacks = Array.isArray(stats['attacks']) ? stats['attacks'] as Record<string, unknown>[] : [];
    return {
      values: pick(stats, [['ini', 'INI'], ['lep', 'LE'], ['rs', 'RS'], ['gs', 'GS']]),
      attacks: attacks.map(attack => pick(attack, [['name', ''], ['at', 'AT'], ['pa', 'PA'], ['tp', 'TP']])),
    };
  });

  protected readonly candidates = computed(() => {
    const fighting = new Set(this.combatants().map(combatant => combatant.person?.id));
    return this.people()
      .filter(person => !isDead(person) && !fighting.has(person.id) && this.matches(person.name))
      .sort((a, b) => Number(!!b.pc) - Number(!!a.pc) || a.name.localeCompare(b.name, 'de'));
  });

  protected readonly amount = computed(() => {
    switch (this.segment()) {
      case 'enemies': return this.enemy() ? this.count() : 0;
      case 'people': return this.personIds().size;
      case 'free': return this.name().trim() ? 1 : 0;
    }
  });

  constructor() {
    effect(() => {
      const enemyId = this.props()?.enemyId ?? null;
      untracked(() => this.enemyId.set(enemyId));
    });
  }

  protected show(segment: Segment): void {
    this.chosenSegment.set(segment);
    this.search.set('');
    this.error.set('');
  }

  protected toggle(personId: string): void {
    this.personIds.update(ids => {
      const next = new Set(ids);
      if (!next.delete(personId)) next.add(personId);
      return next;
    });
  }

  protected async submit(): Promise<void> {
    if (!this.amount() || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    try {
      if (await this.add()) this.dismissPopover.emit(true);
      else this.error.set('Das Hinzufügen ist fehlgeschlagen.');
    } catch (error) {
      console.error(error);
      this.error.set('Das Hinzufügen ist fehlgeschlagen.');
    } finally {
      this.saving.set(false);
    }
  }

  private async add(): Promise<boolean> {
    switch (this.segment()) {
      case 'enemies': return this.combat.addEnemies(this.enemy()!, this.count(), this.rollInitiative());
      case 'free': return this.combat.addCombatant(this.name().trim());
      case 'people': {
        for (const person of this.people().filter(p => this.personIds().has(p.id))) {
          if (!await this.combat.addCombatant(person)) return false;
          // Whoever is in stays in, so a second try adds only the rest.
          this.toggle(person.id);
        }
        return true;
      }
    }
  }

  private matches(name: string): boolean {
    return name.toLowerCase().includes(this.search().trim().toLowerCase());
  }
}
