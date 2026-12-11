import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, inject } from '@angular/core';
import { faCheck, faXmark } from '@fortawesome/free-solid-svg-icons';
import { Observable, of } from 'rxjs';
import { distinctUntilChanged, map, switchMap } from 'rxjs/operators';

import type { Combatant } from '../../models/combatant';
import type { WeaponDamageRoll } from '../../../dice/models/roll';
import { DamageRequestService } from '../../services/damage-request.service';
import { AuthService } from '../../../core/services/auth.service';
import { armorOf, proposedDamage } from '../../attack-rolls';

/** The GM's list of damage requests from players, to confirm with an editable SP value or reject. */
@Component({
  selector: 'app-damage-requests',
  templateUrl: './damage-requests.component.html',
  styleUrls: ['./damage-requests.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class DamageRequestsComponent {
  private auth = inject(AuthService);
  private requests = inject(DamageRequestService);
  private cdr = inject(ChangeDetectorRef);

  @Input() combatants: Combatant[] = [];

  faCheck = faCheck;
  faXmark = faXmark;

  /** Follows user$ because the GM role arrives late; players never subscribe to the requests. */
  pending$: Observable<WeaponDamageRoll[]> = this.auth.user$.pipe(
    map(user => !!user?.isGM),
    distinctUntilChanged(),
    switchMap(isGM => isGM ? this.requests.watchPending() : of([])),
  );

  private edited = new Map<string, string | number | null>();
  private busy = new Set<string>();
  errors: Record<string, string> = {};


  roller(roll: WeaponDamageRoll): string {
    const c = this.find(roll.combatantId);
    return c ? (c.person?.name ?? c.name ?? 'Unbekannt') : 'Unbekannt';
  }


  /** The target, only while it is still in the fight and has life points. */
  target(roll: WeaponDamageRoll): Combatant | null {
    const c = this.find(roll.targetCombatantId);
    return c && (c.attributes ?? []).some(a => a.type === 'lep') ? c : null;
  }


  targetName(c: Combatant): string {
    return c.person?.name ?? c.name ?? 'Unbekannt';
  }


  armor(roll: WeaponDamageRoll): number {
    const t = this.target(roll);
    return t ? armorOf(t) : 0;
  }


  damage(roll: WeaponDamageRoll): string | number | null {
    return this.edited.has(roll.id) ? this.edited.get(roll.id)! : proposedDamage(roll.total, this.armor(roll));
  }


  setDamage(roll: WeaponDamageRoll, value: string | number | null) {
    this.edited.set(roll.id, value);
  }


  valid(roll: WeaponDamageRoll): boolean {
    const v = this.damage(roll);
    return typeof v === 'number' && Number.isInteger(v) && v >= 0;
  }


  isBusy(roll: WeaponDamageRoll): boolean {
    return this.busy.has(roll.id);
  }


  async confirm(roll: WeaponDamageRoll) {
    if (this.busy.has(roll.id) || !this.target(roll) || !this.valid(roll)) return;
    this.busy.add(roll.id);
    delete this.errors[roll.id];
    const error = await this.requests.apply(roll.id, this.damage(roll) as number);
    // On success the row stays busy until the realtime refresh removes it.
    if (error) {
      this.busy.delete(roll.id);
      this.errors[roll.id] = error;
    }
    this.cdr.markForCheck();
  }


  async reject(roll: WeaponDamageRoll) {
    if (this.busy.has(roll.id)) return;
    this.busy.add(roll.id);
    delete this.errors[roll.id];
    const ok = await this.requests.reject(roll.id);
    if (!ok) {
      this.busy.delete(roll.id);
      this.errors[roll.id] = 'Bereits bearbeitet.';
    }
    this.cdr.markForCheck();
  }


  private find(id: string | null): Combatant | undefined {
    return id ? (this.combatants ?? []).find(c => c.id === id) : undefined;
  }
}
