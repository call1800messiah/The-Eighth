import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';

import { ApiService } from '../../core/services/api.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { DiceRollerService } from '../../dice/services/dice-roller.service';
import type { WeaponDamageRoll } from '../../dice/models/roll';
import type { Combatant } from '../models/combatant';

/** Sends a weapon damage roll to the GM as a request and follows its answer. */
@Injectable({ providedIn: 'root' })
export class DamageRequestService {
  private api = inject(ApiService);
  private realtime = inject(RealtimeService);

  /** Active combatants other than the roller that have life points. */
  targetsFor(roller: Combatant, combatants: Combatant[]): Combatant[] {
    return combatants.filter(c =>
      c.active && c.id !== roller.id && (c.attributes ?? []).some(a => a.type === 'lep'));
  }


  async send(rollId: string, targetCombatantId: string): Promise<boolean> {
    const { error } = await this.api.from('rolls')
      .update({ target_combatant_id: targetCombatantId, damage_status: 'pending' })
      .eq('id', rollId);
    if (error) {
      console.error(error);
      return false;
    }
    return true;
  }


  watchRoll(rollId: string): Observable<WeaponDamageRoll | null> {
    return this.realtime.watchOne<any>('rolls', rollId).pipe(
      map(row => row ? DiceRollerService.transformRoll(row) as WeaponDamageRoll : null),
    );
  }


  /** Requests waiting for the GM, oldest first. */
  watchPending(): Observable<WeaponDamageRoll[]> {
    return this.realtime.watch<any>(
      'rolls',
      q => q.select('*').eq('damage_status', 'pending').order('created_at'),
      'pending-damage',
      ['rolls'],
    ).pipe(
      map(rows => (rows ?? []).map(row => DiceRollerService.transformRoll(row) as WeaponDamageRoll)),
    );
  }


  /** Applies confirmed damage in the database; returns the error message, or null on success. */
  async apply(rollId: string, damage: number): Promise<string | null> {
    const { error } = await this.api.rpc('apply_damage', { p_roll_id: rollId, p_damage: damage });
    if (error) {
      console.error(error);
      return error.message;
    }
    return null;
  }


  /** Rejects a pending request; false when it failed or was already handled (no row changed). */
  async reject(rollId: string): Promise<boolean> {
    const { data, error } = await this.api.from('rolls')
      .update({ damage_status: 'rejected' })
      .eq('id', rollId)
      .eq('damage_status', 'pending')
      .select('id') as { data: any[] | null; error: any };
    if (error) {
      console.error(error);
      return false;
    }
    return (data?.length ?? 0) > 0;
  }
}
