import { Component, EventEmitter, Input, OnInit, Output, ChangeDetectionStrategy, inject } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup } from '@angular/forms';

import type { PopoverChild } from '../../../shared';
import type { Combatant } from '../../models/combatant';
import { CombatService } from '../../services/combat.service';
import { AuthService } from '../../../core/services/auth.service';
import { PopoverService } from '../../../core/services/popover.service';
import { EditCombatantStatsComponent } from '../edit-combatant-stats/edit-combatant-stats.component';



@Component({
  selector: 'app-combatant-menu',
  templateUrl: './combatant-menu.component.html',
  styleUrls: ['./combatant-menu.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class CombatantMenuComponent implements OnInit, PopoverChild {
  private combatService = inject(CombatService);
  private auth = inject(AuthService);
  private popover = inject(PopoverService);

  @Input() props: Combatant;
  @Output() dismissPopover = new EventEmitter<boolean>();
  combatantForm = new UntypedFormGroup({
    name: new UntypedFormControl(''),
  });
  deleteDisabled = true;

  ngOnInit(): void {
    this.combatantForm.patchValue(this.props);
  }



  /** Read at call time: the role arrives after the menu is created (#92). */
  get canEditStats(): boolean {
    return !!this.auth.user?.isGM && !!this.props?.stats;
  }


  editStats() {
    const combatant = this.props;
    // A popover cannot open another while it is showing: close this one first.
    this.dismissPopover.emit(true);
    this.popover.showPopover(`Werte: ${combatant.name}`, EditCombatantStatsComponent, combatant);
  }


  removeCombatant() {
    this.combatService.removeCombatant(this.props.id);
    this.dismissPopover.emit(true);
  }


  save() {
    const combatant: Combatant = {
      ...this.combatantForm.value,
    };

    this.combatService.store(combatant, this.props.id);
    this.dismissPopover.emit(true);
  }


  toggleDelete() {
    this.deleteDisabled = !this.deleteDisabled;
  }
}
