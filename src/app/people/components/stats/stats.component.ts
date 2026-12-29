import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, OnInit, inject } from '@angular/core';
import { firstValueFrom, from, map, Observable } from 'rxjs';
import type { EnemySchema, Stats } from '@the-eighth/stat-blocks';
import type { Person, EditCapabilityProps } from '../../models';
import { PeopleService } from '../../services/people.service';
import { AuthService } from '../../../core/services/auth.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { ToastService } from '../../../core/services/toast.service';
import { RulesService } from '../../../rules/services/rules.service';
import type { AllowedAttribute } from '../../../rules/models/allowed-attribute';
import { PanelService } from '../../../core/services/panel.service';
import type { Combatant } from '../../../combat/models/combatant';
import { CombatService } from '../../../combat/services/combat.service';
import { DiceRollerService } from '../../../dice/services/dice-roller.service';
import { CheckRollService } from '../../../shared/services/check-roll.service';
import type { EnergyChange } from '../../../shared/ui/energy-strip/energy-strip.component';
import { combatValues } from '../../combat-values';

@Component({
  selector: 'app-stats',
  templateUrl: './stats.component.html',
  styleUrl: './stats.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class StatsComponent implements OnInit, OnChanges {
  private auth = inject(AuthService);
  private schemas = inject(EnemySchemaService);
  private people = inject(PeopleService);
  private rules = inject(RulesService);
  private toast = inject(ToastService);
  private combat = inject(CombatService);
  private dice = inject(DiceRollerService);
  private checks = inject(CheckRollService);
  private changes = inject(ChangeDetectorRef);

  @Input() person: Person;
  @Input() mode: 'combat' | 'held' | 'values' | 'energy' = 'combat';
  schema$: Observable<EnemySchema | null>;
  readonly panel = inject(PanelService);
  attacks: Stats[] = [];
  otherStats: Person['combatStats'];
  definitions: AllowedAttribute[] = [];
  values: ReturnType<typeof combatValues> = [];
  edition: number;
  /** Held during a fight: who is in it, for the initiative button. */
  fighters$: Observable<Combatant[]>;
  hasAttacks = false;
  editingAttacks = false;
  editingAttributes = false;
  capability: EditCapabilityProps;
  error = '';

  ngOnInit(): void {
    if (this.mode === 'combat' || this.mode === 'values') {
      this.schema$ = from(this.schemas.getSchema()).pipe(map(schema => {
        this.hasAttacks = !!schema?.fields.some(field => field.key === 'attacks');
        return schema && { ...schema, fields: schema.fields.filter(field => field.key !== 'attacks') };
      }));
    }
    if (this.mode === 'held') this.fighters$ = this.combat.getCombatants();
    if (this.mode !== 'energy') {
      this.rules.getRulesConfig().then(config => {
        this.edition = config.edition;
        this.definitions = config.allowedAttributes.filter(d => d.displayStyle !== 'bar');
        this.refresh();
        // The combatant panel around it is OnPush.
        this.changes.markForCheck();
      });
    }
  }

  ngOnChanges(): void {
    this.refresh();
  }

  private refresh(): void {
    this.values = combatValues(this.person.attributes ?? [], this.edition, this.person.combatStats);
    const { attacks, ...rest } = this.person.combatStats ?? {};
    this.otherStats = Object.keys(rest).length ? rest : null;
    this.attacks = Array.isArray(attacks) ? attacks : [];
  }

  isOwnerOrCan(access: string): boolean {
    const user = this.auth.user;
    return !!user && !!(user.isGM || user[access] || user.id === this.person.owner);
  }

  attribute(type: string) {
    return this.person.attributes?.find(a => a.type === type);
  }

  async change(change: EnergyChange): Promise<void> {
    const { type, ...changes } = change;
    const saved = this.attribute(type)
      ? await this.people.changeAttribute(this.person.id, type, changes)
      : await this.people.updateAttribute(this.person.id, { current: 1, max: 1, ...change });
    if (!saved) this.failed();
  }

  async remove(type: string): Promise<void> {
    if (!await this.people.deleteAttribute(this.person.id, type)) this.failed();
  }

  async saveAttributes(form: HTMLFormElement): Promise<void> {
    const data = new FormData(form);
    const id = this.person.id;
    this.error = '';
    for (const { shortCode: type } of this.definitions) {
      const field = data.get(type);
      const old = this.attribute(type);
      if (field == null || (!old && field === '') || (old && field !== '' && old.current === Number(field))) continue;
      const ok = field === '' ? await this.people.deleteAttribute(id, type)
        : await this.people.updateAttribute(id, { type, current: Number(field), max: old?.max ?? Number(field) });
      if (!ok) {
        this.error = 'Wert konnte nicht gespeichert werden: ' + type.toUpperCase();
        return;
      }
    }
    this.editingAttributes = false;
  }

  showRule(id: string): void {
    if (!this.panel.openRule(id, this.person.id, this.mode === 'held')) {
      this.toast.show('Erst das Formular speichern oder abbrechen.');
    }
  }

  editRule(id: string): void {
    const types = ['skill', 'spell', 'feat', 'advantage', 'disadvantage', 'cantrip', 'liturgy'] as const;
    for (const type of types) {
      const capability = this.person[`${type}s`]?.find(rule => rule.id === id);
      if (capability) {
        this.capability = { type, person: this.person, capability };
        return;
      }
    }
  }

  get initiative(): number | string | undefined {
    return this.values.find(item => item.code === 'ini')?.value;
  }

  isFighting(fighters: Combatant[] | null): boolean {
    return !!fighters?.some(fighter => fighter.person?.id === this.person.id);
  }

  initiativeDice(value: number | string): string {
    return typeof value === 'number' ? `${value}+1W6` : value;
  }

  /** Rolls initiative; a character already in the fight takes the result. */
  async rollInitiative(expression: string): Promise<void> {
    const person = this.person;
    try {
      const fighters = await firstValueFrom(this.combat.getCombatants());
      const fighter = fighters.find(f => f.person?.id === person.id);
      const { total } = await this.dice.rollInitiative(fighter?.id ?? null, expression);
      const saved = fighter && this.isOwnerOrCan('editStats')
        && await this.combat.setInitiative(fighter.id, total, fighter.active);
      const outcome = saved ? 'im Kampf' : 'nicht eingetragen';
      this.checks.showResult({
        name: 'Initiative', title: 'Initiative', modifier: 0, dice: [total], outcome, success: true,
        text: ['Initiative', total, outcome].join(' · '),
      });
    } catch (error) {
      console.error('Initiative roll failed', error);
      this.toast.show('Würfeln ist fehlgeschlagen.');
    }
  }

  private failed(): void {
    this.toast.show('Änderung ist fehlgeschlagen.');
  }
}
