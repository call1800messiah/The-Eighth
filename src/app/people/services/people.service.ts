import { Injectable, inject, signal } from '@angular/core';
import { BehaviorSubject, combineLatest, combineLatestWith, Observable, withLatestFrom } from 'rxjs';
import { map, take } from 'rxjs/operators';

import type { Advantage, Cantrip, Disadvantage, Feat, Liturgy, Person, Relative, Skill } from '../models';
import type { Attribute } from '../../shared';
import type { Stats } from '@the-eighth/stat-blocks';
import { readDate, storeDate } from '../../core/calendar/date-columns';
import type { AddableRule } from '../../rules';
import type { Place } from '../../places/models/place';
import { ApiService } from '../../core/services/api.service';
import { IMAGE_WIDTH, StorageService } from '../../core/services/storage.service';
import { UtilService } from '../../core/services/util.service';
import { DataService } from '../../core/services/data.service';
import { PlaceService } from '../../places/services/place.service';
import { RulesService } from '../../rules/services/rules.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { DisplayImageService } from '../../core/services/display-image.service';
import type { DisplayImages } from '../../core/models/image';



@Injectable({
  providedIn: 'root'
})
export class PeopleService {
  private api = inject(ApiService);
  private data = inject(DataService);
  private displayImages = inject(DisplayImageService);
  private place = inject(PlaceService);
  private realtime = inject(RealtimeService);
  private rules = inject(RulesService);
  private storage = inject(StorageService);

  static readonly collection = 'people';
  static readonly relativeTypes = {
    children: 'Kinder',
    parents: 'Eltern',
    partners: 'Partner',
    siblings: 'Geschwister',
  };
  // Rule type -> junction table. Capabilities are rows in these tables, not
  // columns on `people`, so they are written directly rather than through
  // store(). Note liturgy maps to person_liturgies, while the Person field is
  // `liturgys`.
  private static readonly capabilityTables: Record<string, string> = {
    advantage: 'person_advantages',
    cantrip: 'person_cantrips',
    disadvantage: 'person_disadvantages',
    feat: 'person_feats',
    liturgy: 'person_liturgies',
    skill: 'person_skills',
    spell: 'person_spells',
  };
  private people$: BehaviorSubject<Person[]>;
  private readonly peopleLoaded = signal(false);
  /** They have arrived once; before, an empty list says nothing. */
  readonly loaded = this.peopleLoaded.asReadonly();



  private static resolveAllRelatives(people: Person[]): Person[] {
    people.forEach(person => {
      Object.values(person.relatives).forEach((relatives: Relative[]) => {
        relatives.map((relative) => {
          const p = people.find(r => r.id === relative.id);
          if (p) {
            relative.name = p.name;
            relative.owner = p.owner;
          } else {
            delete relative.id;
          }
          return relative;
        });
      });
    });
    return people;
  }


  private static resolveRules(person: Person, row: any, rules: AddableRule[]): Person {
    const resolvedPerson = { ...person };

    if (row.person_advantages) {
      resolvedPerson.advantages = row.person_advantages.reduce((acc: Advantage[], pa: any) => {
        const rule = rules.find(r => r.id === pa.rule_id);
        if (rule && rule.type === 'advantage') {
          const advantage: Advantage = { id: pa.rule_id, name: rule.name };
          if (pa.level) advantage.level = pa.level;
          if (pa.details) advantage.details = pa.details;
          acc.push(advantage);
        }
        return acc;
      }, []).sort(UtilService.orderByName);
    }

    if (row.person_cantrips) {
      resolvedPerson.cantrips = row.person_cantrips.reduce((acc: Cantrip[], pc: any) => {
        const rule = rules.find(r => r.id === pc.rule_id);
        if (rule && rule.type === 'cantrip') {
          acc.push({ id: pc.rule_id, name: rule.name, ...(rule.category ? { category: rule.category } : {}) });
        }
        return acc;
      }, []).sort(UtilService.orderByName);
    }

    if (row.person_disadvantages) {
      resolvedPerson.disadvantages = row.person_disadvantages.reduce((acc: Disadvantage[], pd: any) => {
        const rule = rules.find(r => r.id === pd.rule_id);
        if (rule && rule.type === 'disadvantage') {
          const disadvantage: Disadvantage = { id: pd.rule_id, name: rule.name };
          if (pd.level) disadvantage.level = pd.level;
          if (pd.details) disadvantage.details = pd.details;
          acc.push(disadvantage);
        }
        return acc;
      }, []).sort(UtilService.orderByName);
    }

    if (row.person_feats) {
      resolvedPerson.feats = row.person_feats.reduce((acc: Feat[], pf: any) => {
        const rule = rules.find(r => r.id === pf.rule_id);
        if (rule && rule.type === 'feat') {
          const feat: Feat = { id: pf.rule_id, name: rule.name };
          if (rule.category) feat.category = rule.category;
          if (pf.level) feat.level = pf.level;
          if (pf.details) feat.details = pf.details;
          acc.push(feat);
        }
        return acc;
      }, []).sort(UtilService.orderByName);
    }

    if (row.person_liturgies) {
      resolvedPerson.liturgys = row.person_liturgies.reduce((acc: Liturgy[], pl: any) => {
        const rule = rules.find(r => r.id === pl.rule_id);
        if (rule && rule.type === 'liturgy') {
          const liturgy: Liturgy = { id: pl.rule_id, name: rule.name, value: pl.value };
          if (rule.category) liturgy.category = rule.category;
          if (rule.attributeOne) liturgy.attributeOne = rule.attributeOne;
          if (rule.attributeTwo) liturgy.attributeTwo = rule.attributeTwo;
          if (rule.attributeThree) liturgy.attributeThree = rule.attributeThree;
          acc.push(liturgy);
        }
        return acc;
      }, []).sort(UtilService.orderByName);
    }

    if (row.person_skills) {
      resolvedPerson.skills = row.person_skills.reduce((acc: Skill[], ps: any) => {
        const rule = rules.find(r => r.id === ps.rule_id);
        if (rule && rule.type === 'skill') {
          acc.push({
            attributeOne: rule.attributeOne,
            attributeThree: rule.attributeThree,
            attributeTwo: rule.attributeTwo,
            ...(rule.category ? { category: rule.category } : {}),
            ...(rule.encumbrance ? { encumbrance: rule.encumbrance } : {}),
            id: ps.rule_id,
            name: rule.name,
            value: ps.value,
          });
        }
        return acc;
      }, []).sort(UtilService.orderByName);
    }

    if (row.person_spells) {
      resolvedPerson.spells = row.person_spells.reduce((acc: Skill[], ps: any) => {
        const rule = rules.find(r => r.id === ps.rule_id);
        if (rule && rule.type === 'spell') {
          acc.push({
            attributeOne: rule.attributeOne,
            attributeThree: rule.attributeThree,
            attributeTwo: rule.attributeTwo,
            ...(rule.category ? { category: rule.category } : {}),
            id: ps.rule_id,
            name: rule.name,
            value: ps.value,
          });
        }
        return acc;
      }, []).sort(UtilService.orderByName);
    }

    return resolvedPerson;
  }



  async deleteAttribute(personId: string, type: string): Promise<boolean> {
    const { error } = await this.api.from('person_attributes' as any)
      .delete()
      .eq('person_id', personId)
      .eq('type', type);
    return !error;
  }


  /**
   * Add or update one capability (skill, spell, advantage, ...) on a person.
   *
   * `value` is a number for the valued types (skill, spell, liturgy, cantrip)
   * and a { level, details } object for the descriptive ones (advantage,
   * disadvantage, feat).
   */
  async storeCapability(
    personId: string,
    type: string,
    ruleId: string,
    value: number | { details?: string; level?: string },
  ): Promise<boolean> {
    const table = PeopleService.capabilityTables[type];
    if (!table) {
      return false;
    }

    const row: Record<string, any> = { person_id: personId, rule_id: ruleId };
    if (typeof value === 'number') {
      row['value'] = value;
    } else {
      row['details'] = value?.details ?? null;
      row['level'] = value?.level ?? null;
    }

    const { error } = await this.api.from(table as any)
      .upsert(row, { onConflict: 'person_id,rule_id' });
    return !error;
  }


  async deleteCapability(personId: string, type: string, ruleId: string): Promise<boolean> {
    const table = PeopleService.capabilityTables[type];
    if (!table) {
      return false;
    }

    const { error } = await this.api.from(table as any)
      .delete()
      .eq('person_id', personId)
      .eq('rule_id', ruleId);
    return !error;
  }


  getPeople(): Observable<Person[]> {
    if (!this.people$) {
      this.people$ = new BehaviorSubject<Person[]>([]);
      combineLatest([this.realtime.watch<any>(
        'people',
        query => query.select(`
          *,
          person_advantages(rule_id, level, details),
          person_cantrips(rule_id, value),
          person_disadvantages(rule_id, level, details),
          person_feats(rule_id, level, details),
          person_liturgies(rule_id, value),
          person_skills(rule_id, value),
          person_spells(rule_id, value),
          person_attributes(type, current, max),
          person_tags(tag),
          person_relationships!person_id(related_person_id, relationship_type)
        `),
        'people',
        // Capabilities and attributes live in junction tables, so a change to
        // one does not touch the `people` row that is being watched. Without
        // these, adding or removing a skill only shows up after a reload.
        [
          'person_attributes',
          'person_advantages',
          'person_cantrips',
          'person_disadvantages',
          'person_feats',
          'person_liturgies',
          'person_skills',
          'person_spells',
          'person_tags',
        ],
      ),
      // Portraits and banners are image links, so a new portrait changes no
      // `people` row either; combining re-emits on it.
      this.displayImages.watch('person')]).pipe(
        withLatestFrom(this.place.getPlaces().pipe(
          map((places) => places.reduce((all, p) => {
            all[p.id] = p;
            return all;
          }, {}) as Record<string, Place>),
        )),
        // A direct rule link may load people first. Resolve holders again when
        // the rules arrive, and refresh character rows after editing a rule.
        combineLatestWith(this.rules.getDynamicRules()),
        map(this.deserializePeople.bind(this)),
        map(PeopleService.resolveAllRelatives),
        map((people: Person[]) => people.sort(UtilService.orderByName)),
      ).subscribe((people) => {
        this.peopleLoaded.set(true);
        this.people$.next(people);
      });
    }
    return this.people$;
  }


  getPersonById(id: string): Observable<Person> {
    return this.getPeople().pipe(
      map((people) => people.find(person => person.id === id)),
    );
  }


  store(person: Partial<Person>, personId?: string) {
    const cleaned: any = { ...person };
    storeDate(cleaned, 'birth');
    storeDate(cleaned, 'death');
    if ('location' in cleaned) {
      const loc = cleaned.location;
      cleaned.location_id = loc && typeof loc === 'object' ? (loc.id || null) : (loc || null);
      delete cleaned.location;
    }
    if ('xpSpent' in cleaned) {
      cleaned.xp_spent = Number.isInteger(cleaned.xpSpent) ? cleaned.xpSpent : null;
      delete cleaned.xpSpent;
    }
    return this.data.store(cleaned, PeopleService.collection, personId);
  }


  /**
   * Bring a person's rows in person_tags from `previous` to `next`. Only the
   * difference is written, so tags that stay keep their rows.
   */
  async storeTags(personId: string, previous: string[], next: string[]): Promise<boolean> {
    const added = next.filter(tag => !previous.includes(tag));
    const removed = previous.filter(tag => !next.includes(tag));

    if (removed.length > 0) {
      const { error } = await this.api.from('person_tags' as any)
        .delete()
        .eq('person_id', personId)
        .in('tag', removed);
      if (error) {
        console.error(error);
        return false;
      }
    }

    if (added.length > 0) {
      const { error } = await this.api.from('person_tags' as any)
        .upsert(
          added.map(tag => ({ person_id: personId, tag })),
          { onConflict: 'person_id,tag', ignoreDuplicates: true },
        );
      if (error) {
        console.error(error);
        return false;
      }
    }

    return true;
  }


  async updateAttribute(personId: string, attribute: Attribute): Promise<boolean> {
    const { error } = await this.api.from('person_attributes' as any)
      .upsert({
        person_id: personId,
        type: attribute.type,
        current: attribute.current,
        max: attribute.max,
      }, { onConflict: 'person_id,type' });
    return !error;
  }

  /** Changes only the given fields of an attribute the person has, so a value changed meanwhile stays. */
  async changeAttribute(personId: string, type: string, changes: { current?: number; max?: number }): Promise<boolean> {
    const { data, error } = await this.api.from('person_attributes' as any)
      .update(changes)
      .eq('person_id', personId)
      .eq('type', type)
      .select('type') as { data: any; error: any };
    return !error && !!data?.length;
  }

  /** Replaces the attacks inside combat_stats and keeps every other stat; no attacks removes the key. */
  async updateAttacks(personId: string, current: Stats | null, attacks: Stats[]): Promise<boolean> {
    const { attacks: _previous, ...rest } = current ?? {};
    const combatStats = attacks.length ? { ...rest, attacks } : rest;
    const { error } = await this.api.from('people' as any)
      .update({ combat_stats: combatStats })
      .eq('id', personId);
    return !error;
  }

  private deserializePeople([[[rows, displayImages], placeMap], rules]: [[[any[], Map<string, DisplayImages>], Record<string, Place>], any]): Person[] {
    return rows.map(row => {
      let person: Person = {
        access: [],
        banner: null,
        birth: readDate(row.birth_day, row.birth_precision),
        birthLegacy: [row.birthday_legacy, row.birthyear_legacy].filter(v => v != null).join(' ') || null,
        collection: PeopleService.collection,
        combatStats: row.combat_stats ?? null,
        culture: row.culture || null,
        death: readDate(row.death_day, row.death_precision),
        deathLegacy: row.deathday_legacy || null,
        height: row.height !== undefined ? row.height : null,
        image: null,
        id: row.id,
        name: row.name || '',
        owner: row.owner_id,
        status: row.status ?? 'published',
        pc: row.pc || false,
        profession: row.profession || null,
        race: row.race || null,
        relatives: {},
        states: [],
        tags: (row.person_tags || []).map((pt: any) => pt.tag),
        title: row.title || null,
        xp: row.xp || 0,
        xpSpent: row.xp_spent ?? null,
      };

      person = PeopleService.resolveRules(person, row, rules);

      const { portrait, banner } = displayImages.get(row.id) ?? {};
      if (portrait) {
        person.image = this.storage.getImageURL(portrait.path, IMAGE_WIDTH.large);
        person.imageThumb = this.storage.getImageURL(portrait.path, IMAGE_WIDTH.thumb);
        person.imageId = portrait.imageId;
      }
      if (banner) {
        person.banner = this.storage.getImageURL(banner.path, IMAGE_WIDTH.thumb);
        person.bannerId = banner.imageId;
      }
      if (row.location_id) {
        person.location = {
          name: placeMap[row.location_id]?.name ?? row.location_id,
        };
        if (placeMap[row.location_id]) {
          person.location.id = row.location_id;
        }
      }
      if (row.person_relationships) {
        const relMap: Record<string, Relative[]> = {};
        row.person_relationships.forEach((pr: any) => {
          if (!relMap[pr.relationship_type]) {
            relMap[pr.relationship_type] = [];
          }
          relMap[pr.relationship_type].push({ id: pr.related_person_id, name: 'Unbekannt' });
        });
        person.relatives = relMap;
      }
      if (row.person_attributes) {
        person.attributes = row.person_attributes.map((pa: any) => ({
          type: pa.type,
          current: pa.current,
          max: pa.max,
        }));
      }

      return person;
    });
  }
}
