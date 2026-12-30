import { ChangeDetectionStrategy, Component, computed, effect, inject, linkedSignal, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

import { AuthService } from '../../../core/services/auth.service';
import { LookupService } from '../../../core/services/lookup.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PanelService } from '../../../core/services/panel.service';
import { PopoverService } from '../../../core/services/popover.service';
import type { LookupRef } from '../../../core/models/lookup';
import type { Person } from '../../../people/models/person';
import { PeopleService } from '../../../people/services/people.service';
import type { FilterChip } from '../../../shared/ui/filter-chips/filter-chips.component';
import { attributeCheck } from '../../../shared/ui/values/rule-rows';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';
import { readSetting, storeSetting } from '../../../shared/utils/stored-setting';
import type { AddableRule } from '../../models';
import { RulesService } from '../../services/rules.service';
import { EditRuleComponent } from '../edit-rule/edit-rule.component';

const FILTER = 'rules-filter';

const TYPES: readonly AddableRule['type'][] = ['advantage', 'disadvantage', 'feat', 'skill', 'spell', 'cantrip', 'liturgy'];

const toRow = (rule: AddableRule) => ({
  id: rule.id,
  name: rule.name,
  category: ('category' in rule && rule.category) || '',
  /** What has to be chosen when a character takes the rule. */
  pills: [
    ...('hasLevels' in rule && rule.hasLevels ? ['Stufen'] : []),
    ...('requiresDetails' in rule && rule.requiresDetails ? ['Auswahl'] : []),
  ],
  check: 'attributeOne' in rule ? attributeCheck(rule) : '',
  ref: { type: 'rule', id: rule.id, name: rule.name } as LookupRef,
});

/** Regeln: every rule by type; one opens in the panel. docs/design/components/RuleBrowser. */
@Component({
  selector: 'app-rules-list',
  templateUrl: './rules-list.component.html',
  styleUrl: './rules-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class RulesListComponent {
  private readonly lookup = inject(LookupService);
  private readonly panel = inject(PanelService);
  private readonly popover = inject(PopoverService);
  private readonly rulesService = inject(RulesService);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  private readonly people = toSignal(inject(PeopleService).getPeople(), { initialValue: [] as Person[] });
  private readonly rules = toSignal(this.rulesService.getDynamicRules(), { initialValue: [] as AddableRule[] });
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);

  protected readonly filter = signal(readSetting(FILTER));
  protected readonly onlyMine = signal(false);

  private readonly mine = computed(() => {
    const id = this.user()?.id;
    return new Set(this.people().filter(person => id && person.owner === id).flatMap(person =>
      TYPES.flatMap(type => ((person as any)[`${type}s`] as { id: string }[] ?? []).map(own => own.id))));
  });
  protected readonly available = computed(() =>
    this.rules().filter(rule => TYPES.includes(rule.type) && (!this.onlyMine() || this.mine().has(rule.id))));
  protected readonly chips = computed<FilterChip[]>(() => TYPES
    .map(type => ({ key: type, label: RulesService.ruleTypes[type].label, count: this.available().filter(rule => rule.type === type).length }))
    .filter(chip => chip.count));
  protected readonly type = linkedSignal<FilterChip[], string | null>({
    source: this.chips,
    computation: (chips, previous) => chips.find(chip => chip.key === previous?.value)?.key ?? null,
  });
  protected readonly sections = computed(() => {
    const query = parseFilterQuery(this.filter());
    return this.chips()
      .filter(chip => this.type() === null || this.type() === chip.key)
      .map(({ key, label }) => ({
        type: key,
        label,
        rules: this.available()
          .filter(rule => rule.type === key && matchesFilterQuery(query, [rule.name, label, 'category' in rule ? rule.category : '']))
          .map(toRow),
      }))
      .filter(section => section.rules.length);
  });
  protected readonly emptyText = computed(() => {
    if (!this.rulesService.loaded()) return 'Lädt …';
    if (!this.rules().length) return 'Noch keine Regeln.';
    return this.available().length ? 'Keine Regel passt zum Filter.' : 'Deine Charaktere haben noch keine Regeln.';
  });
  /** The rule the panel shows, marked in the list. */
  protected readonly openId = computed(() => {
    const current = this.lookup.current();
    return this.panel.activeTool() === 'search' && current?.type === 'rule' ? current.id : null;
  });

  constructor() {
    inject(NavigationService).setPageLabel('Regeln');

    // Rules have no page of their own: a link to one opens it over the list,
    // once, whatever happens to the rules afterwards.
    const linked = computed(() => {
      const id = this.params()?.get('rule');
      return id && this.rules().some(rule => rule.id === id) ? id : null;
    });
    effect(() => {
      const id = linked();
      if (!id) return;
      untracked(() => this.lookup.open({ type: 'rule', id, name: this.rules().find(rule => rule.id === id)!.name }));
    });
  }

  setFilter(text: string): void {
    this.filter.set(text);
    storeSetting(FILTER, text);
  }

  add(): void {
    this.popover.showPopover('Neue Regel', EditRuleComponent, {});
  }
}
