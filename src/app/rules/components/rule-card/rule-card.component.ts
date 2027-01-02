import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AuthService } from '../../../core/services/auth.service';
import { PanelService } from '../../../core/services/panel.service';
import { PeopleService } from '../../../people/services/people.service';
import { canSee, visibleName } from '../../../people/person-access';
import { isDead } from '../../../people/models/person';
import { CheckRollService } from '../../../shared/services/check-roll.service';
import { attributeCheck, checkValues } from '../../../shared/ui/values/rule-rows';
import type { AddableRule } from '../../models';
import { RulesService } from '../../services/rules.service';
import { EditRuleComponent } from '../edit-rule/edit-rule.component';

export const RULE_TYPE_LABELS: Record<AddableRule['type'], string> = {
  advantage: 'Vorteil', disadvantage: 'Nachteil', feat: 'Sonderfertigkeit',
  skill: 'Talent', spell: 'Zauber', liturgy: 'Liturgie', cantrip: 'Zaubertrick',
};

function properties(rule: AddableRule) {
  const fields: [string, string][] = [];
  const add = (label: string, value?: string) => {
    if (value != null && value !== '') fields.push([label, value]);
  };
  if ('modifier' in rule) add('Modifikator', rule.modifier);
  if ('increaseFactor' in rule) add('Steigerung', rule.increaseFactor);
  if ('level' in rule) add('Stufe', rule.level);
  if ('usage' in rule && rule.usage) add('Art', RulesService.featUsageTypes[rule.usage]);
  if ('combatTechniques' in rule) add('Kampftechniken', rule.combatTechniques);
  if ('encumbrance' in rule) add('Behinderung', rule.encumbrance);
  if ('alternatives' in rule) add('Ersatzweise', rule.alternatives);
  if ('specializations' in rule) add('Spezialisierungen', rule.specializations);
  if ('applications' in rule) add('Anwendungsgebiete', rule.applications);
  if ('castingTime' in rule) add(rule.type === 'spell' ? 'Zauberdauer' : 'Liturgiedauer', rule.castingTime);
  if ('range' in rule) add('Reichweite', rule.range);
  if ('target' in rule) add('Ziel', rule.target);
  if ('duration' in rule) add('Wirkungsdauer', rule.duration);
  if ('cost' in rule) add('Kosten', rule.cost);
  if ('requirements' in rule) add('Voraussetzungen', rule.requirements);
  if ('prevalence' in rule) add('Verbreitung', rule.prevalence);
  if ('variants' in rule) add('Varianten', rule.variants);
  if ('reversalis' in rule) add('Reversalis', rule.reversalis);
  return fields;
}

@Component({
  selector: 'app-rule-card',
  templateUrl: './rule-card.component.html',
  styleUrl: './rule-card.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class RuleCardComponent {
  readonly ruleId = input.required<string>();
  readonly personId = input<string>();
  /** Inside Suche, which has its own header and keeps links in the panel. */
  readonly inLookup = input(false);
  readonly closed = output<void>();

  private readonly panel = inject(PanelService);
  private readonly user = toSignal(inject(AuthService).user$);
  private readonly rules = toSignal(inject(RulesService).getDynamicRules(), { initialValue: [] });
  private readonly people = toSignal(inject(PeopleService).getPeople(), { initialValue: [] });
  protected readonly rolls = inject(CheckRollService);
  protected readonly detail = computed(() => {
    const rule = this.rules().find(item => item.id === this.ruleId());
    if (!rule) return null;
    return {
      rule,
      heading: [RULE_TYPE_LABELS[rule.type], 'category' in rule && rule.category].filter(Boolean).join(' · '),
      check: 'attributeOne' in rule ? attributeCheck(rule) : null,
      fields: properties(rule),
      text: rule.rules?.trim() || ('description' in rule ? rule.description : ''),
    };
  });

  protected readonly holders = computed(() => {
    const rule = this.detail()?.rule;
    const user = this.user();
    if (!rule || !user) return [];
    return this.people().flatMap(person => {
      if (!canSee(user, person, 'viewStats')) return [];
      const own = person[`${rule.type}s`]?.find(item => item.id === rule.id);
      if (!own) return [];
      const value = 'value' in own ? own.value : null;
      const level = 'level' in own && own.level ? 'Stufe ' + own.level : '';
      const details = 'details' in own ? own.details : '';
      const name = visibleName(user, person);
      return [{
        id: person.id, name, image: person.imageThumb,
        dead: isDead(person),
        value,
        label: value != null ? ({ skill: 'Talentwert', spell: 'Zauberwert', liturgy: 'Liturgiewert' }[rule.type] || 'Wert')
          : [level, details && 'gewählt: ' + details].filter(Boolean).join(' · '),
        summary: value ?? [level, details].filter(Boolean).join(' · '),
        check: 'attributeOne' in rule ? checkValues(rule, person.attributes ?? []) : null,
      }];
    });
  });
  protected readonly current = computed(() => this.holders().find(person => person.id === this.personId()));
  /** The dead are left out of "Bei" unless asked for. */
  protected readonly showDead = signal(false);
  protected readonly anyDead = computed(() => this.holders().some(holder => holder.dead));
  protected readonly shownHolders = computed(() =>
    this.showDead() ? this.holders() : this.holders().filter(holder => !holder.dead));

  leavePanel(): void {
    if (this.personId()) this.panel.dismissRule();
  }

  edit(rule: AddableRule): void {
    this.panel.openForm('Regel bearbeiten', EditRuleComponent, rule, this.personId() ? this.panel.rule() : undefined);
  }
}
