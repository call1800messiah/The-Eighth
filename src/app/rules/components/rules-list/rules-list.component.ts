import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { attributeCheck } from '../../../shared/ui/values/rule-rows';
import { BehaviorSubject, combineLatest, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { faPlus } from '@fortawesome/free-solid-svg-icons';
import type { AddableRule } from '../../models';
import { RulesService } from '../../services/rules.service';
import { PopoverService } from '../../../core/services/popover.service';
import { EditRuleComponent } from '../edit-rule/edit-rule.component';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';



@Component({
  selector: 'app-rules-list',
  templateUrl: './rules-list.component.html',
  styleUrl: './rules-list.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class RulesListComponent {
  private popover = inject(PopoverService);
  private rulesService = inject(RulesService);

  private readonly router = inject(Router);
  readonly selected$ = inject(ActivatedRoute).queryParamMap.pipe(map(params => params.get('rule')));
  readonly attributeCheck = attributeCheck;

  closeRule(): void {
    this.router.navigate(['/rules'], { replaceUrl: true });
  }

  faPlus = faPlus;
  filteredRules$: Observable<Record<string,AddableRule[]>>;
  filterText$: BehaviorSubject<string>;
  initialFilterText: string;
  ruleTypes = RulesService.ruleTypes;

  constructor() {
    this.initialFilterText = localStorage.getItem('rules-filter') || '';
    this.filterText$ = new BehaviorSubject<string>(this.initialFilterText);
    this.filteredRules$ = combineLatest([
      this.rulesService.getDynamicRules(),
      this.filterText$
    ]).pipe(
      map(this.filterRulesByText),
      map(this.groupByTypeAndCategory)
    );
  }


  editRule(rule: AddableRule) {
    this.popover.showPopover('Regel bearbeiten', EditRuleComponent, rule);
  }


  onFilterChanged(text: string) {
    localStorage.setItem('rules-filter', text);
    this.filterText$.next(text);
  }


  showAddDialog() {
    this.popover.showPopover('Neue Regel', EditRuleComponent);
  }


  private filterRulesByText([rules, text]: [AddableRule[], string]): AddableRule[] {
    const query = parseFilterQuery(text);
    return rules.filter((rule) => matchesFilterQuery(query, [rule.name, RulesService.ruleTypes[rule.type].label]));
  }


  private groupByTypeAndCategory(rules: AddableRule[]): Record<string, AddableRule[]> {
    return rules.reduce((acc, rule) => {
      const key = rule.type;
      if (!acc[key]) {
        acc[key] = [];
      }
      acc[key].push(rule);
      return acc;
    }, {});
  }
}
