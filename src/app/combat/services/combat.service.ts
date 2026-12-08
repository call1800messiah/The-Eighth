import { Injectable, Injector, inject } from '@angular/core';
import { combineLatest, firstValueFrom, from, Observable, of } from 'rxjs';
import { catchError, map, take } from 'rxjs/operators';

import { parseDice, rollDice, type Stats } from '@the-eighth/stat-blocks';

import type { Combatant } from '../models/combatant';
import type { Person } from '../../people';
import type { Attribute, CombatState } from '../../shared';
import type { Rules } from '../../rules';
import { ApiService } from '../../core/services/api.service';
import { PeopleService } from '../../people/services/people.service';
import { RulesService } from '../../rules/services/rules.service';
import type { Enemy } from '../../enemies/models/enemy';
import { environment } from '../../../environments/environment';
import { DEFAULT_THRESHOLDS, POOL_ATTRIBUTES } from '../health';
import { placeAround, type Point } from '../map/geometry';
import { RealtimeService } from '../../core/services/supabase-realtime.service';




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
  private healthThresholds: Promise<number[]> | undefined;

  static readonly collection = 'combatants';
  static readonly combatCollection = 'combatants';
  private combatants$: Observable<Combatant[]>;
  private activeSessionId: string;
  private rules: Rules;

  constructor() {
    this.rulesService.getRulesConfig().then((rules) => this.rules = rules);
  }



  async addCombatant(combatant: Person | string) {
    const sessionId = await this.getActiveSessionId();
    if (!sessionId) return;

    if (typeof combatant !== 'string' && combatant.id) {
      // The database copies the person's pool attributes (migration 030).
      await this.api.from('combatants' as any)
        .insert({
          combat_session_id: sessionId,
          person_id: combatant.id,
          active: true,
          initiative: 0,
        });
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
    }
  }


  /** Percentages at which players see an enemy's condition change; [75, 50, 25] unless the tenant sets others. */
  getHealthThresholds(): Promise<number[]> {
    if (!this.healthThresholds) {
      this.healthThresholds = (async () => {
        const { data, error } = await (this.api.from('rules_config' as any)
          .select('health_thresholds')
          .eq('tenant', environment.tenant) as any);
        const stored = data?.[0]?.health_thresholds;
        if (error || !Array.isArray(stored) || stored.length !== 3 || !stored.every(n => typeof n === 'number' && Number.isFinite(n))) {
          return [...DEFAULT_THRESHOLDS];
        }
        return stored as number[];
      })().catch(() => [...DEFAULT_THRESHOLDS]);
    }
    return this.healthThresholds;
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


  getIdsOfPeopleInFight(): Observable<string[]> {
    return this.getCombatants().pipe(
      map((fighters) => this.transformPeopleFighting(fighters)),
    );
  }


  async removeCombatant(id: string) {
    await this.api.from('combatants' as any)
      .delete()
      .eq('id', id);
  }


  removeCombatantByPersonId(id: string) {
    this.getCombatants().pipe(
      take(1),
      map((combatants) => {
        return combatants.find((fighter) => fighter.person && fighter.person.id === id);
      }),
    ).subscribe((fighter) => {
      if (fighter) {
        this.removeCombatant(fighter.id);
      }
    });
  }


  async setInitiative(combatantId: string, initiative: number, active: boolean) {
    await this.api.from('combatants' as any)
      .update({ active, initiative })
      .eq('id', combatantId);
  }


  async setStates(combatantId: string, states: CombatState[]) {
    // Delete existing states
    await this.api.from('combatant_states' as any)
      .delete()
      .eq('combatant_id', combatantId);

    // Insert new states
    if (states && states.length > 0) {
      const rows = states.map(s => ({
        combatant_id: combatantId,
        state: s.name,
      }));
      await this.api.from('combatant_states' as any).insert(rows);
    }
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


  async store(combatant: Partial<Combatant>, combatantId: string) {
    const update: any = {};
    if (combatant.active !== undefined) update.active = combatant.active;
    if (combatant.initiative !== undefined) update.initiative = combatant.initiative;
    if (combatant.name !== undefined) update.name = combatant.name;

    await this.api.from('combatants' as any)
      .update(update)
      .eq('id', combatantId);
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
        initiative: row.initiative,
        name: row.name || null,
        person: person || undefined,
        states: states.length > 0 ? states : null,
        enemyId: row.enemy_id ?? null,
        stats: row.stats ?? null,
      };
    }).sort((a, b) => {
      if (a.active && !b.active) return -1;
      if (!a.active && b.active) return 1;
      if (a.initiative > b.initiative) return -1;
      if (a.initiative < b.initiative) return 1;
      return 0;
    });
  }


  private transformPeopleFighting(fighters: Combatant[]): string[] {
    return fighters.reduce((all: string[], fighter) => {
      if (fighter.person) {
        all.push(fighter.person.id);
      }
      return all;
    }, []);
  }
}
