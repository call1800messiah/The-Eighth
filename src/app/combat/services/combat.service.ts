import { Injectable, Injector, inject } from '@angular/core';
import { combineLatest, firstValueFrom, from, Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

import { parseDice, rollDice, type Stats } from '@the-eighth/stat-blocks';

import type { Combatant } from '../models/combatant';
import type { CombatSession } from '../models/combat-session';
import type { Person } from '../../people';
import type { Attribute, CombatState } from '../../shared';
import type { Rules } from '../../rules';
import { ApiService } from '../../core/services/api.service';
import { PeopleService } from '../../people/services/people.service';
import { RulesService } from '../../rules/services/rules.service';
import type { Enemy } from '../../enemies/models/enemy';
import { POOL_ATTRIBUTES } from '../health';
import { placeAround, type Point } from '../map/geometry';
import { RealtimeService } from '../../core/services/supabase-realtime.service';




/** The order next_turn() (migration 041) goes by: initiative, then id; who is down comes last. */
function byTurnOrder(a: Combatant, b: Combatant): number {
  return Number(b.active) - Number(a.active)
    || b.initiative - a.initiative
    || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

@Injectable({
  providedIn: 'root',
})
export class CombatService {
  private api = inject(ApiService);
  private peopleService = inject(PeopleService);
  private realtime = inject(RealtimeService);
  private rulesService = inject(RulesService);
  // CombatMapService injects this service, so it is resolved on first use.
  private injector = inject(Injector);

  static readonly collection = 'combatants';
  static readonly combatCollection = 'combatants';
  private combatants$: Observable<Combatant[]>;
  private session$: Observable<CombatSession | null>;
  private activeSessionId: string;
  private rules: Rules;

  constructor() {
    this.rulesService.getRulesConfig().then((rules) => this.rules = rules);
  }



  async addCombatant(combatant: Person | string): Promise<boolean> {
    const sessionId = await this.getActiveSessionId();
    if (!sessionId) return false;

    if (typeof combatant !== 'string' && combatant.id) {
      // The database copies the person's pool attributes (migration 030).
      const { error } = await this.api.from('combatants' as any)
        .insert({
          combat_session_id: sessionId,
          person_id: combatant.id,
          active: true,
          initiative: 0,
        });
      return !error;
    } else {
      const name = typeof combatant === 'string' ? combatant : (combatant as any).name;
      const { data, error } = await this.api.from('combatants' as any)
        .insert({
          combat_session_id: sessionId,
          name,
          active: true,
          initiative: 0,
        })
        .select('id')
        .single() as { data: any; error: any };

      if (!error && this.rules?.allowedAttributes?.find((att) => att.shortCode === 'lep')) {
        await this.api.from('combatant_attributes' as any).insert({
          combatant_id: data.id,
          type: 'lep',
          current: 30,
          max: 30,
        });
      }
      return !error;
    }
  }


  /**
   * Adds `count` numbered copies of an enemy to the running fight (GM only,
   * add_enemy_combatants()). With a map, they get tokens around its centre.
   */
  async addEnemies(enemy: Enemy, count: number, rollInitiative: boolean): Promise<boolean> {
    const sessionId = await this.getActiveSessionId();
    if (!sessionId) return false;

    const stats: Stats = enemy.stats ?? {};
    const attributes = POOL_ATTRIBUTES
      .filter(type => typeof stats[type] === 'number' && Number.isFinite(stats[type] as number))
      .map(type => ({ type, current: Math.round(stats[type] as number), max: Math.round(stats[type] as number) }));
    const dice = rollInitiative && typeof stats['ini'] === 'string' ? parseDice(stats['ini']) : null;
    const initiatives = Array.from({ length: count }, () => dice ? rollDice(dice) : 0);

    const { CombatMapService } = await import('./combat-map.service');
    const mapService = this.injector.get(CombatMapService);
    const map = await firstValueFrom(mapService.getMap());
    let positions: Point[] | null = null;
    if (map) {
      const tokens = await firstValueFrom(mapService.getTokenPositions());
      const center = { x: map.size.width / 2, y: map.size.height / 2 };
      positions = placeAround(center, count, map.grid, map.size, [...tokens.values()]);
    }

    const { error } = await this.api.rpc('add_enemy_combatants' as any, {
      p_session_id: sessionId,
      p_enemy_id: enemy.id,
      p_name: enemy.name,
      p_stats: stats,
      p_attributes: attributes,
      p_initiatives: initiatives,
      p_positions: positions,
    } as any);
    return !error;
  }


  /** Replaces a combatant's copy of its enemy's stat block. */
  async updateStats(combatantId: string, stats: Stats): Promise<boolean> {
    const { error } = await this.api.from('combatants' as any)
      .update({ stats })
      .eq('id', combatantId);
    return !error;
  }


  getCombatants(): Observable<Combatant[]> {
    if (!this.combatants$) {
      this.combatants$ = combineLatest([
        this.peopleService.getPeople(),
        // The rules only add the details of each state; if they fail to load,
        // the combatants are still listed, with their states' names alone.
        from(this.rulesService.getRulesConfig()).pipe(catchError(() => of(null as Rules))),
        this.realtime.watch<any>(
          'combatants',
          query => query.select('*, combatant_attributes(*), combatant_states(*)'),
          'combatants',
          ['combatant_attributes', 'combatant_states'],
        ),
      ]).pipe(
        map(([people, rules, fighters]) => this.transformCombatants(people, rules, fighters)),
      );
    }
    return this.combatants$;
  }


  /** The running fight with its round and whose turn it is; null when there is none. */
  getSession(): Observable<CombatSession | null> {
    this.session$ ??= this.realtime.watch<any>(
      'combat_sessions',
      // Not turn_history: only the database reads it.
      query => query.select('id, round, active_combatant_id, places(name)').eq('is_active', true).limit(1),
      'active-combat-session',
    ).pipe(
      map(([row]) => row ? { id: row.id, round: row.round, activeCombatantId: row.active_combatant_id, placeName: row.places?.name ?? null } : null),
    );
    return this.session$;
  }


  /** Weiter: the next combatant's turn (GM only, next_turn()). */
  nextTurn(): Promise<boolean> {
    return this.turn('next_turn');
  }


  /** Zurück: undoes the last step. */
  previousTurn(): Promise<boolean> {
    return this.turn('previous_turn');
  }


  /** Back to round 1 for the next fight. */
  restartTurns(): Promise<boolean> {
    return this.turn('restart_turns');
  }


  private async turn(step: 'next_turn' | 'previous_turn' | 'restart_turns'): Promise<boolean> {
    const sessionId = await this.getActiveSessionId();
    if (!sessionId) return false;
    const { error } = await this.api.rpc(step, { p_session_id: sessionId });
    if (error) console.error(error);
    return !error;
  }


  async removeCombatant(id: string): Promise<boolean> {
    const { error } = await this.api.from('combatants' as any)
      .delete()
      .eq('id', id);
    return !error;
  }


  async setInitiative(combatantId: string, initiative: number, active: boolean) {
    const { error } = await this.api.from('combatants' as any)
      .update({ active, initiative })
      .eq('id', combatantId);
    return !error;
  }


  async addState(combatantId: string, state: string): Promise<boolean> {
    const { error } = await this.api.from('combatant_states' as any).insert({ combatant_id: combatantId, state });
    return !error;
  }


  async removeState(combatantId: string, state: string): Promise<boolean> {
    const { error } = await this.api.from('combatant_states' as any)
      .delete()
      .eq('combatant_id', combatantId)
      .eq('state', state);
    return !error;
  }


  /** Sets the current value of a pool: on the person if there is one (the copy follows), else on the combatant. */
  async changeEnergy(combatant: Combatant, type: string, current: number): Promise<boolean> {
    const attribute = combatant.attributes.find(a => a.type === type);
    if (!attribute) return false;
    const changed = { ...attribute, current };
    return combatant.person
      ? !!await this.peopleService.updateAttribute(combatant.person.id, changed)
      : this.updateCombatantAttribute(combatant.id, changed);
  }


  async updateCombatantAttribute(combatantId: string, attribute: Attribute): Promise<boolean> {
    const { error } = await this.api.from('combatant_attributes' as any)
      .upsert({
        combatant_id: combatantId,
        type: attribute.type,
        current: attribute.current,
        max: attribute.max,
      }, { onConflict: 'combatant_id,type' });
    return !error;
  }


  async store(combatant: Partial<Combatant>, combatantId: string): Promise<boolean> {
    const update: any = {};
    if (combatant.active !== undefined) update.active = combatant.active;
    if (combatant.initiative !== undefined) update.initiative = combatant.initiative;
    if (combatant.name !== undefined) update.name = combatant.name;

    const { error } = await this.api.from('combatants' as any)
      .update(update)
      .eq('id', combatantId);
    return !error;
  }


  /**
   * The running combat session, created if there is none. Creating one needs
   * a GM (combat_sessions_insert_policy); for anyone else this is null then.
   */
  ensureActiveSession(): Promise<string | null> {
    return this.getActiveSessionId();
  }


  private async getActiveSessionId(): Promise<string | null> {
    if (this.activeSessionId) return this.activeSessionId;

    const { data, error } = await this.api.from('combat_sessions' as any)
      .select('id')
      .eq('is_active', true)
      .limit(1)
      .single() as { data: any; error: any };

    if (error || !data) {
      // Create a new session
      const { data: newSession, error: createError } = await this.api.from('combat_sessions' as any)
        .insert({ name: 'Combat', is_active: true })
        .select('id')
        .single() as { data: any; error: any };
      if (createError) return null;
      this.activeSessionId = newSession.id;
    } else {
      this.activeSessionId = data.id;
    }
    return this.activeSessionId;
  }


  private transformCombatants(people: Person[], rules: Rules, fighters: any[]): Combatant[] {
    const statesByName = new Map((rules?.states || []).map((state) => [state.name, state]));
    return fighters.map(row => {
      const person = row.person_id ? people.find((p) => p.id === row.person_id) : undefined;
      const attrs = (row.combatant_attributes || []).map((a: any) => ({
        type: a.type,
        current: a.current,
        max: a.max,
      }));
      // Only the state's name is stored; its modifiers and link are in the rules.
      const states: CombatState[] = (row.combatant_states || []).map((s: any) =>
        // Copied, so no combatant shares an object with the rules config.
        ({ ...(statesByName.get(s.state) ?? { name: s.state, modifiers: [] }) }),
      );

      return {
        id: row.id,
        active: row.active,
        attributes: person?.attributes?.length ? person.attributes : attrs,
        hasActed: !!row.has_acted,
        initiative: row.initiative ?? 0,
        name: row.name || null,
        person: person || undefined,
        states: states.length > 0 ? states : null,
        enemyId: row.enemy_id ?? null,
        stats: row.stats ?? null,
      };
    }).sort(byTurnOrder);
  }

}
