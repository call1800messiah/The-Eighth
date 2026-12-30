import { Injectable, inject } from '@angular/core';
import { combineLatest, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import type { Achievement } from '../models/achievement';
import type { Person } from '../../people/models/person';
import { UtilService } from '../../core/services/util.service';
import { PeopleService } from '../../people/services/people.service';
import { DataService } from '../../core/services/data.service';
import { ApiService } from '../../core/services/api.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { DisplayImageService } from '../../core/services/display-image.service';
import type { DisplayImages } from '../../core/models/image';
import { IMAGE_WIDTH, StorageService } from '../../core/services/storage.service';



@Injectable({
  providedIn: 'root'
})
export class AchievementService {
  private api = inject(ApiService);
  private data = inject(DataService);
  private displayImages = inject(DisplayImageService);
  private peopleService = inject(PeopleService);
  private realtime = inject(RealtimeService);
  private storage = inject(StorageService);

  static readonly collection = 'achievements';
  private achievements$: Observable<Achievement[]>;



  getAchievements(): Observable<Achievement[]> {
    if (!this.achievements$) {
      this.achievements$ = combineLatest([
        this.realtime.watch<any>(
          'achievements',
          query => query.select('*, achievement_people(person_id)'),
          'achievements',
          ['achievement_people'],
        ),
        this.peopleService.getPeople(),
        this.displayImages.watch('achievement'),
      ]).pipe(
        map(([achievements, people, displayImages]) => this.transformAchievements(achievements, people, displayImages)),
        map((achievements) => achievements.sort(UtilService.orderByUnlocked)),
      );
    }
    return this.achievements$;
  }


  /** What a person earned; RLS already left out what the viewer may not see. */
  getAchievementsForPerson(personId: string): Observable<Achievement[]> {
    return this.getAchievements().pipe(
      map(achievements => achievements.filter(achievement => (
        achievement.people.some(person => person.id === personId)
      ))),
    );
  }


  /** `people` may be given as ids. */
  async store(achievement: Partial<Omit<Achievement, 'people'>> & { people?: (Person | string)[] }, achievementId?: string) {
    const peopleIds: string[] = (achievement.people as any[] || [])
      .map(p => typeof p === 'string' ? p : p?.id)
      .filter(Boolean);
    const cleaned: any = { ...achievement };
    delete cleaned.people;

    const result = await this.data.store(cleaned, AchievementService.collection, achievementId);

    if (result.success && result.id) {
      await this.api.from('achievement_people' as any).delete().eq('achievement_id', result.id);
      if (peopleIds.length > 0) {
        await this.api.from('achievement_people' as any)
          .insert(peopleIds.map(personId => ({ achievement_id: result.id, person_id: personId })));
      }
    }
    return result;
  }


  private transformAchievements(rows: any[], people: Person[], displayImages: Map<string, DisplayImages>): Achievement[] {
    return rows.map(row => {
      const personIds: string[] = (row.achievement_people || []).map((ap: any) => ap.person_id);
      const icon = displayImages.get(row.id)?.icon;
      return {
        access: [],
        collection: AchievementService.collection,
        id: row.id,
        name: row.name,
        description: row.description,
        unlocked: new Date(row.unlocked),
        icon: icon ? this.storage.getImageURL(icon.path, IMAGE_WIDTH.thumb) : null,
        ...(icon && { iconId: icon.imageId }),
        people: people.filter((person) => personIds.includes(person.id)),
        owner: row.owner_id,
      };
    });
  }
}
