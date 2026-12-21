import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import type { AddableRule } from '../../models';
import { RulesService } from '../../services/rules.service';
import { BodyLayerDirective } from '../../../shared/directives/body-layer.directive';

@Component({
  selector: 'app-rule-card',
  templateUrl: './rule-card.component.html',
  styleUrl: './rule-card.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  // Full screen, over the shell too.
  hostDirectives: [BodyLayerDirective],
  standalone: false
})
export class RuleCardComponent {
  @Input() rule: AddableRule;
  @Output() ruleClicked: EventEmitter<AddableRule> = new EventEmitter<AddableRule>();
  usageTypes = RulesService.featUsageTypes;
  ruleTypes = RulesService.ruleTypes;
}
