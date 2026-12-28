import { IconComponent } from '../../icon/icon.component';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { from, of } from 'rxjs';
import { catchError, distinctUntilChanged, map, startWith, switchMap } from 'rxjs/operators';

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
  imports: [IconComponent, NgTemplateOutlet, UiRuleRowComponent, UiValueButtonComponent],
  templateUrl: './values.component.html',
  styleUrl: './values.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiValuesComponent {
  private readonly rolls = inject(CheckRollService);
  private readonly pinsService = inject(PinnedRulesService);
  private readonly toast = inject(ToastService);

  readonly selectedRule = input<string | null>(null);
  readonly compact = input(false);
  readonly editable = input(false);
  readonly editRule = output<string>();
  readonly person = input.required<Person>();
  /** The rule whose card the page should show. */
  readonly ruleInfo = output<string>();

  protected readonly filter = signal('');
  /**
   * Pins clicked here, shown at once; each is dropped once the stored pins
   * agree with it (or the write failed, or the person changed), so the view
   * then follows pins changed elsewhere.
   */
  private readonly pending = signal<ReadonlyMap<string, boolean>>(new Map());
  /** "<person>|<rule>" with a write on its way: one at a time each. */
  private readonly writing = new Set<string>();

  private readonly definitions = toSignal(
    from(inject(RulesService).getRulesConfig()).pipe(
      map(rules => rules?.allowedAttributes ?? []),
      catchError(error => {
        console.error('Loading the attribute definitions failed', error);
        return of([] as AllowedAttribute[]);
      }),
    ),
    { initialValue: [] as AllowedAttribute[] },
  );
  private readonly stored = toSignal(
    toObservable(computed(() => this.person().id)).pipe(
      distinctUntilChanged(),
      // No pins of the previous person while the next one's load.
      switchMap(id => this.pinsService.watch(id).pipe(
        startWith(new Set<string>() as ReadonlySet<string>),
        catchError(() => of(new Set<string>() as ReadonlySet<string>)),
      )),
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
    effect(() => {
      const stored = this.stored();
      const pending = untracked(this.pending);
      const person = untracked(this.person).id;
      const settled = [...pending].filter(([id, value]) => !this.writing.has(`${person}|${id}`) && stored.has(id) === value);
      if (settled.length) {
        const next = new Map(pending);
        settled.forEach(([id]) => next.delete(id));
        this.pending.set(next);
      }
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
  protected readonly talents = computed(() => this.alphabetical(this.person().skills ?? [], 'column'));
  protected readonly spells = computed(() => this.alphabetical(this.person().spells ?? [], 'inline'));
  protected readonly liturgies = computed(() => grouped(
    (this.person().liturgys ?? []).filter(rule => matchesFilter(rule.name, this.filter())), valued,
  ));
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
    const personId = this.person().id;
    const key = `${personId}|${id}`;
    if (this.writing.has(key)) {
      return;
    }
    this.writing.add(key);
    this.pending.update(map => new Map(map).set(id, pinned));
    const ok = await this.pinsService.toggle(personId, id, pinned);
    this.writing.delete(key);
    if (this.person().id !== personId) {
      return;
    }
    if (!ok || this.stored().has(id) === pinned) {
      // Failed: back to what is stored. Agreed already: follow the stored pins.
      this.pending.update(map => {
        const next = new Map(map);
        next.delete(id);
        return next;
      });
    }
    if (!ok) {
      this.toast.show(PIN_FAILED);
    }
  }

  onFilter(event: Event): void {
    this.filter.set((event.target as HTMLInputElement).value);
  }

  private alphabetical(rules: ValuedRule[], unchecked: 'inline' | 'column'): Row[] {
    return rules.filter(rule => matchesFilter(rule.name, this.filter()))
      .sort((a, b) => a.name.localeCompare(b.name, 'de'))
      .map(rule => ({ view: toRuleRow(rule, unchecked), rule }));
  }
}

const valued = (rule: ValuedRule): Row => ({ view: toRuleRow(rule), rule });
const plain = (rule: PlainRule): Row => ({ view: toPlainRow(rule), rule });

function grouped<T extends { category?: string }>(items: T[], row: (item: T) => Row): Group[] {
  return groupByCategory(items).map(group => ({ category: group.category, rows: group.items.map(row) }));
}
