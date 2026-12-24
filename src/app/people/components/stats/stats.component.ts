import { ChangeDetectionStrategy, Component, Input, OnChanges, OnInit, inject } from '@angular/core';
import { firstValueFrom, from, map, Observable } from 'rxjs';
import type { EnemySchema } from '@the-eighth/stat-blocks';
import type { Person, EditCapabilityProps } from '../../models';
import { PeopleService } from '../../services/people.service';
import { AuthService } from '../../../core/services/auth.service';
import { EnemySchemaService } from '../../../core/services/enemy-schema.service';
import { ToastService } from '../../../core/services/toast.service';
import { RulesService } from '../../../rules/services/rules.service';
import type { AllowedAttribute } from '../../../rules/models/allowed-attribute';
import { PanelService } from '../../../core/services/panel.service';
import { CombatService } from '../../../combat/services/combat.service';
import { checkResult, confirmResult, CheckKind, CheckResult, CombatRollRules } from '../../../combat/attack-rolls';
import { DiceRollerService } from '../../../dice/services/dice-roller.service';
import { CheckRollService, formatModifier } from '../../../shared/services/check-roll.service';
import type { EnergyChange } from '../../../shared/ui/energy-strip/energy-strip.component';
import { combatValues } from '../../combat-values';

interface Attack {
  id: string;
  name?: string;
  kind?: string;
  at?: number;
  pa?: number;
  tp?: string;
  notes?: string;
}

/** A critical or fumble whose confirmation roll is still open. */
interface PendingCheck {
  rollId: string;
  name: string;
  modifier: number;
  result: CheckResult;
  rules: CombatRollRules;
}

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

  @Input() person: Person;
  @Input() mode: 'combat' | 'held' | 'values' | 'energy' = 'combat';
  schema$: Observable<EnemySchema | null>;
  readonly panel = inject(PanelService);
  attacks: Attack[] = [];
  otherStats: Person['combatStats'];
  definitions: AllowedAttribute[] = [];
  values: ReturnType<typeof combatValues> = [];
  edition: number;
  hasAttacks = false;
  editingAttacks = false;
  editingAttributes = false;
  capability: EditCapabilityProps;
  damageBonus = 0;
  pending: PendingCheck | null = null;
  confirming = false;
  error = '';

  ngOnInit(): void {
    if (this.mode === 'combat' || this.mode === 'values') {
      this.schema$ = from(this.schemas.getSchema()).pipe(map(schema => {
        this.hasAttacks = !!schema?.fields.some(field => field.key === 'attacks');
        return schema && { ...schema, fields: schema.fields.filter(field => field.key !== 'attacks') };
      }));
      this.rules.getRulesConfig().then(config => {
        this.edition = config.edition;
        this.definitions = config.allowedAttributes.filter(d => d.displayStyle !== 'bar');
        this.refresh();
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
    const existing = this.attribute(change.type);
    const attribute = { current: 1, max: 1, ...existing, ...change };
    if (!await this.people.updateAttribute(this.person.id, attribute)) this.failed();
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

  initiativeDice(value: number | string): string {
    return typeof value === 'number' ? `${value}+1W6` : value;
  }

  async roll(kind: CheckKind | 'damage' | 'initiative', attack?: Attack, initiative?: string): Promise<void> {
    const person = this.person;
    const name = attack?.name || 'Waffe';
    const bonus = this.damageBonus;
    try {
      const fighters = await firstValueFrom(this.combat.getCombatants());
      const fighter = fighters.find(f => f.person?.id === person.id);
      if (kind === 'initiative') {
        const { total } = await this.dice.rollInitiative(fighter?.id ?? null, initiative);
        const saved = fighter && this.isOwnerOrCan('editStats')
          && await this.combat.setInitiative(fighter.id, total, fighter.active);
        this.result('Initiative', total, saved ? 'im Kampf' : 'nicht eingetragen');
      } else if (kind === 'damage') {
        const { total } = await this.dice.rollWeaponDamage(fighter?.id ?? null, name, attack.tp, bonus);
        this.damageBonus = 0;
        this.result(name, total, 'TP', true, bonus);
      } else {
        const rules = await this.schemas.getCombatRollRules();
        const modifier = this.checks.modifier();
        this.checks.setModifier(0);
        const value = kind === 'attack' ? attack.at : attack.pa;
        this.pending = null;
        const { id, roll } = await this.dice.rollCheck(kind, fighter?.id ?? null, name, value, -modifier);
        const result = checkResult(kind, roll, value, -modifier, rules);
        const title = (kind === 'attack' ? 'AT ' : 'PA ') + name;
        const rule = result.special === 'critical' ? rules.critical : rules.fumble;
        const open = !!result.special && !!rule.confirm;
        this.pending = open ? { rollId: id, name: title, modifier, result, rules } : null;
        const outcome = result.label ?? (result.success ? 'Gelungen' : 'Misslungen');
        this.result(title, roll, open ? outcome + ', noch nicht bestätigt' : outcome, result.success, modifier);
      }
    } catch (error) {
      console.error('Character roll failed', error);
      this.toast.show('Würfeln ist fehlgeschlagen.');
    }
  }

  /** The second d20 that decides whether a critical or fumble counts. */
  async confirm(): Promise<void> {
    const pending = this.pending;
    if (!pending || this.confirming) return;
    this.confirming = true;
    try {
      const roll = await this.dice.rollConfirmation(pending.rollId);
      if (this.pending === pending) this.pending = null;
      const { label } = confirmResult(pending.result, roll, pending.rules);
      this.result(pending.name, roll, label, pending.result.success, pending.modifier);
    } catch (error) {
      console.error('Confirmation roll failed', error);
      this.toast.show('Würfeln ist fehlgeschlagen.');
    } finally {
      this.confirming = false;
    }
  }

  private result(name: string, die: number, outcome: string, success = true, modifier = 0): void {
    const title = [name, formatModifier(modifier)].filter(Boolean).join(' ');
    this.checks.showResult({ name, title, modifier, dice: [die], outcome, success, text: [title, die, outcome].join(' · ') });
  }

  private failed(): void {
    this.toast.show('Änderung ist fehlgeschlagen.');
  }
}
