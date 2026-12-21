import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { from } from 'rxjs';
import { distinctUntilChanged, map, switchMap } from 'rxjs/operators';

import { RulesService } from '../../../rules/services/rules.service';
import { ToastService } from '../../../core/services/toast.service';
import { CheckRollService } from '../../services/check-roll.service';
import { PinnedRulesService } from '../../services/pinned-rules.service';
import { UiRuleRowComponent } from '../rule-row/rule-row.component';
import type { RuleRowView } from '../rule-row/rule-row.component';
import { UiValueButtonComponent } from '../value-button/value-button.component';
import type { AllowedAttribute } from '../../../rules/models/allowed-attribute';
import type { Person } from '../../../people/models/person';
import {
  PlainRule, ValuedRule, checkValues, groupByCategory, matchesFilter, toPlainRow, toRuleRow,
} from './rule-rows';

interface AttributeView {
  code: string;
  name: string;
  value: number;
}

interface Row {
  view: RuleRowView;
  rule: ValuedRule | PlainRule;
}

interface Group {
  category: string;
  rows: Row[];
}

const PIN_FAILED = 'Anheften hat nicht geklappt.';
const MISSING = (name: string) => `Für ${name} fehlen Eigenschaften.`;

/**
 * A character's values, for the Werte tab and the Held panel: attributes,
 * advantages, disadvantages, feats, then talents (pinned first), spells,
 * liturgies and cantrips by category. Tapping a value rolls it with the
 * shared modifier (CheckRollService); pins are the viewer's own (migration
 * 039). One markup; the columns follow the container's width.
 */
@Component({
  selector: 'ui-values',
  imports: [NgTemplateOutlet, UiRuleRowComponent, UiValueButtonComponent],
  templateUrl: './values.component.html',
  styleUrl: './values.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiValuesComponent {
  private readonly rolls = inject(CheckRollService);
  private readonly pinsService = inject(PinnedRulesService);
  private readonly toast = inject(ToastService);

  readonly person = input.required<Person>();
  /** The rule whose card the page should show. */
  readonly ruleInfo = output<string>();

  protected readonly filter = signal('');
  /** Pins clicked here, shown at once until the write settles or the person changes. */
  private readonly pending = signal<ReadonlyMap<string, boolean>>(new Map());

  private readonly definitions = toSignal(
    from(inject(RulesService).getRulesConfig()).pipe(map(rules => rules?.allowedAttributes ?? [])),
    { initialValue: [] as AllowedAttribute[] },
  );
  private readonly stored = toSignal(
    toObservable(computed(() => this.person().id)).pipe(
      distinctUntilChanged(),
      switchMap(id => this.pinsService.watch(id)),
    ),
    { initialValue: new Set<string>() as ReadonlySet<string> },
  );

  constructor() {
    let last: string | undefined;
    effect(() => {
      const id = this.person().id;
      if (last !== undefined && last !== id) {
        this.pending.set(new Map());
      }
      last = id;
    });
  }

  pinned(ruleId: string): boolean {
    return this.pending().get(ruleId) ?? this.stored().has(ruleId);
  }

  private readonly attributeViews = computed(() => {
    const own = this.person().attributes ?? [];
    return [...this.definitions()]
      .filter(definition => definition.displayStyle !== 'bar')
      .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
      .map(definition => {
        const attribute = own.find(a => a.type.toLowerCase() === definition.shortCode.toLowerCase());
        return attribute ? { definition, view: { code: definition.shortCode.toUpperCase(), name: definition.name, value: attribute.current } } : null;
      })
      .filter((entry): entry is { definition: AllowedAttribute; view: AttributeView } => entry !== null);
  });
  protected readonly mainAttributes = computed(() =>
    this.attributeViews().filter(a => a.definition.group === 'main').map(a => a.view));
  protected readonly rollableAttributes = computed(() =>
    this.attributeViews().filter(a => a.definition.group !== 'main' && a.definition.rollType).map(a => a.view));
  protected readonly plainAttributes = computed(() =>
    this.attributeViews().filter(a => a.definition.group !== 'main' && !a.definition.rollType).map(a => a.view));

  protected readonly advantages = computed(() => (this.person().advantages ?? []).map(plain));
  protected readonly disadvantages = computed(() => (this.person().disadvantages ?? []).map(plain));
  protected readonly feats = computed(() => grouped(this.person().feats ?? [], plain));

  protected readonly talentCount = computed(() => (this.person().skills ?? []).length);
  protected readonly talents = computed(() => this.filtered(this.person().skills ?? []));
  protected readonly spells = computed(() => this.filtered(this.person().spells ?? []));
  protected readonly liturgies = computed(() => this.filtered(this.person().liturgys ?? []));
  protected readonly cantrips = computed(() =>
    grouped((this.person().cantrips ?? []).filter(c => matchesFilter(c.name, this.filter())), plain));
  protected readonly pinnedRows = computed(() => {
    const person = this.person();
    return [...(person.skills ?? []), ...(person.spells ?? []), ...(person.liturgys ?? [])]
      .filter(rule => this.pinned(rule.id) && matchesFilter(rule.name, this.filter()))
      .map(valued)
      .filter(row => row.view.kind === 'check');
  });

  protected readonly hasRules = computed(() =>
    this.talentCount() + (this.person().spells ?? []).length + (this.person().liturgys ?? []).length
    + (this.person().cantrips ?? []).length > 0);

  rollAttribute(attribute: AttributeView): void {
    this.rolls.rollAttribute(attribute.name, attribute.value);
  }

  roll(row: Row): void {
    const values = checkValues(row.rule as ValuedRule, this.person().attributes ?? []);
    if (!values) {
      this.toast.show(MISSING(row.view.name));
      return;
    }
    this.rolls.rollSkill(row.view.name, values, (row.rule as ValuedRule).value ?? 0);
  }

  async pin(row: Row, pinned: boolean): Promise<void> {
    const id = row.view.id;
    this.pending.update(map => new Map(map).set(id, pinned));
    const ok = await this.pinsService.toggle(this.person().id, id, pinned);
    this.pending.update(map => {
      const next = new Map(map);
      next.delete(id);
      return next;
    });
    if (!ok) {
      this.toast.show(PIN_FAILED);
    } else if (this.stored().has(id) !== pinned) {
      // Keep the new state until the watch catches up.
      this.pending.update(map => new Map(map).set(id, pinned));
    }
  }

  onFilter(event: Event): void {
    this.filter.set((event.target as HTMLInputElement).value);
  }

  private filtered(rules: ValuedRule[]): Group[] {
    return grouped(rules.filter(rule => matchesFilter(rule.name, this.filter())), valued);
  }
}

const valued = (rule: ValuedRule): Row => ({ view: toRuleRow(rule), rule });
const plain = (rule: PlainRule): Row => ({ view: toPlainRow(rule), rule });

function grouped<T extends { category?: string }>(items: T[], row: (item: T) => Row): Group[] {
  return groupByCategory(items).map(group => ({ category: group.category, rows: group.items.map(row) }));
}
