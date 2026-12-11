import { Component, Input, OnChanges, ChangeDetectionStrategy, inject } from '@angular/core';

import type { Attribute, EditAttributeProps } from '../../models';
import type { AllowedAttribute } from '../../../rules';
import { EditAttributeComponent } from '../edit-attribute/edit-attribute.component';
import { PopoverService } from '../../../core/services/popover.service';
import { RulesService } from '../../../rules/services/rules.service';
import { UtilService } from '../../../core/services/util.service';



@Component({
  selector: 'app-bar-attributes',
  templateUrl: './bar-attributes.component.html',
  styleUrl: './bar-attributes.component.scss',
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class BarAttributesComponent implements OnChanges {
  private popover = inject(PopoverService);
  private rulesService = inject(RulesService);

  @Input() attributeValues: Attribute[] = [];
  @Input() canEdit: boolean;
  @Input() altCollection: null | string;
  @Input() personId: string;
  /** The attributes shown as bars, in the order the rules give. */
  bars: Attribute[] = [];
  private barAttributes: AllowedAttribute[] = [];

  constructor() {
    this.rulesService.getRulesConfig().then((rules) => {
      // Sorted as a copy: the rules config is shared app-wide.
      this.barAttributes = [...(rules.allowedAttributes || [])]
        .sort(UtilService.orderByOrder)
        .filter((attribute) => attribute.displayStyle === 'bar');
      this.updateBars();
    });
  }

  // The combat view keeps this component across realtime updates and only
  // swaps the input, so the bars are rebuilt on every change.
  ngOnChanges() {
    this.updateBars();
  }



  editAttribute(attribute: Attribute) {
    if (this.canEdit) {
      this.popover.showPopover<EditAttributeProps>('Wert editieren', EditAttributeComponent, {
        personId: this.personId,
        attribute,
        altCollection: this.altCollection,
      });
    }
  }


  private updateBars() {
    const attributes = this.attributeValues || [];
    this.bars = this.barAttributes.reduce((acc: Attribute[], allowed) => {
      const values = attributes.find((att) => att.type === allowed.shortCode);
      if (values) {
        acc.push(values);
      }
      return acc;
    }, []);
  }
}
