import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { faBolt, faHandSparkles, faHandsPraying, faPersonSwimming, faThumbsDown, faThumbsUp, faWandSparkles } from '@fortawesome/free-solid-svg-icons';

import type { AddableRule, Rules } from '../models';
import { environment } from '../../../environments/environment';
import { ApiService } from '../../core/services/api.service';
import { DataService } from '../../core/services/data.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';



/** The numbers are only for GMs, null for everyone else. */
export interface RuleUsage {
  used: boolean;
  people: number | null;
  enemies: number | null;
  combatants: number | null;
}

@Injectable({
  providedIn: 'root'
})
export class RulesService {
  private api = inject(ApiService);
  private data = inject(DataService);
  private http = inject(HttpClient);
  private realtime = inject(RealtimeService);

  static readonly collection = 'rules';
  static ruleTypes = {
    'advantage': {
      label: 'Vorteile',
      icon: faThumbsUp
    },
    'cantrip': {
      label: 'Zaubertricks',
      icon: faHandSparkles
    },
    'disadvantage': {
      label: 'Nachteile',
      icon: faThumbsDown
    },
    'feat': {
      label: 'Sonderfertigkeiten',
      icon: faBolt
    },
    'liturgy': {
      label: 'Liturgien',
      icon: faHandsPraying
    },
    'skill': {
      label: 'Talente',
      icon: faPersonSwimming
    },
    'spell': {
      label: 'Zauber',
      icon: faWandSparkles
    },
  };
  static featUsageTypes = {
    'passive': 'Passiv',
    'basic': 'Basismanöver',
    'special': 'Spezialmanöver',
  };
  private rulesConfig: Rules;
  private dynamicRules$: BehaviorSubject<AddableRule[]>;
  private readonly rulesLoaded = signal(false);
  /** They have arrived once; before, an empty list says nothing. */
  readonly loaded = this.rulesLoaded.asReadonly();


  getRulesConfig(): Promise<Rules> {
    const jsonFile = `assets/${environment.tenant}/rules.json`;
    return new Promise<Rules>((resolve, reject) => {
      if (this.rulesConfig) {
        resolve(this.rulesConfig);
      } else {
        this.http.get(jsonFile).toPromise().then((response) => {
          this.rulesConfig = response as Rules;
          resolve(this.rulesConfig);
        }).catch((response: any) => {
          reject(`Could not load file '${jsonFile}': ${JSON.stringify(response)}`);
        });
      }
    });
  }


  getDynamicRules(): Observable<AddableRule[]> {
    if (!this.dynamicRules$) {
      this.dynamicRules$ = new BehaviorSubject<AddableRule[]>([]);
      this.realtime.watch<any>(
        'rules',
        undefined,
        'rules',
      ).pipe(
        map(RulesService.transformRules),
      ).subscribe(addableRules => {
        this.dynamicRules$.next(addableRules);
        this.rulesLoaded.set(true);
      });
    }

    return this.dynamicRules$.asObservable();
  }


  store(rule: AddableRule, id?: string): Promise<{ success: boolean; id?: string }> {
    const { name, type, rules: description, id: _id, owner, access, collection, isPrivate, ...metaFields } = rule as any;
    const dbRule: any = {
      name,
      category: type,
      description: description || null,
    };
    if (Object.keys(metaFields).length > 0) {
      dbRule.metadata = metaFields;
    }
    // Rules entered in the app are custom; the seeded ones are static
    if (!id) {
      dbRule.is_custom = true;
    }
    // rules has no owner_id column
    return this.data.store(dbRule, RulesService.collection, id, { owned: false });
  }


  /** Whether a person, an enemy or a combatant has the rule, hidden ones included. Null when unknown. */
  async getUsage(id: string): Promise<RuleUsage | null> {
    const { data, error } = await this.api.rpc('rule_usage', { p_rule_id: id });
    if (error) console.error(error);
    return error ? null : data as unknown as RuleUsage;
  }


  /** Deletes a rule nobody has; the database checks that again. */
  async delete(id: string): Promise<'deleted' | 'used' | 'failed'> {
    const { data, error } = await this.api.rpc('delete_rule', { p_rule_id: id });
    if (error) console.error(error);
    if (error) return 'failed';
    return data ? 'deleted' : 'used';
  }


  private static transformRules(rows: any[]): AddableRule[] {
    return rows.map(row => ({
      id: row.id,
      name: row.name,
      type: row.category,
      rules: row.description,
      ...(row.metadata || {}),
    })).sort((a, b) => a.name.localeCompare(b.name, 'de'));
  }
}
