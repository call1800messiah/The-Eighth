import { Component, Input, OnChanges, ChangeDetectionStrategy, SimpleChanges, inject } from '@angular/core';
import { combineLatest, from, Observable } from 'rxjs';
import { map, shareReplay } from 'rxjs/operators';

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

  @Input() attributeValues$: Observable<Attribute[]>;
  @Input() canEdit: boolean;
  @Input() altCollection: null | string;
  @Input() personId: string;
  allowedAttributes$: Observable<AllowedAttribute[]>;
  attributes$: Observable<Attribute[]>;

  constructor() {
    this.allowedAttributes$ = from(this.rulesService.getRulesConfig()).pipe(
      map((rules) => rules.allowedAttributes),
      // Replayed synchronously, so a new attribute stream renders at once
      // instead of blanking the bars until the promise settles again.
      shareReplay(1),
    );
  }

  // The combat view passes a new stream whenever a combatant changes and keeps
  // this component, so the stream is re-read on every change, not just once.
  ngOnChanges(changes: SimpleChanges) {
    if (!changes['attributeValues$']) {
      return;
    }
    this.attributes$ = combineLatest([
      this.attributeValues$,
      this.allowedAttributes$,
    ]).pipe(
      map(([attributes, allowed]) => {
        return allowed.sort(UtilService.orderByOrder).reduce((acc,attribute) => {
          const attValues = attributes.find((att) => att.type === attribute.shortCode);
          if (attribute.displayStyle === 'bar' && attValues) {
            acc.push(attValues);
          }
          return acc;
        }, []);
      })
    );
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
}
