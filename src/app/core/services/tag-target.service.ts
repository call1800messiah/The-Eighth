import { Injectable, inject } from '@angular/core';
import { combineLatest, Observable, of } from 'rxjs';
import { catchError, map, shareReplay } from 'rxjs/operators';

import type { ImageEntityType } from '../models/image';
import { AuthService } from './auth.service';
import { MentionService } from './mention.service';
import { RealtimeService } from './supabase-realtime.service';
import { visibleName } from '../../people/person-access';
import { markdownToPlainText, mentionRoute, MENTION_ENTITY_TYPES, MentionEntityType } from '../../shared/markdown/mentions';

/** Something an image can be tagged with. */
export interface TagTarget {
  entityType: ImageEntityType;
  entityId: string;
  name: string;
  /** Further text the picker matches, e.g. a note's content. */
  searchText?: string;
}

export const TAG_TYPE_LABELS: Record<ImageEntityType, string> = {
  person: 'Person',
  place: 'Ort',
  quest: 'Abenteuer',
  note: 'Notiz',
  enemy: 'Gegner',
  achievement: 'Achievement',
  historic_event: 'Ereignis',
};

/** Where a tag's entity is shown, or null for one without a page. */
export function tagRoute(entityType: ImageEntityType, entityId: string): { path: string; queryParams?: Record<string, string> } | null {
  if ((MENTION_ENTITY_TYPES as readonly string[]).includes(entityType)) {
    return mentionRoute(entityType as MentionEntityType, entityId);
  }
  if (entityType === 'achievement') {
    return { path: '/achievements', queryParams: { achievement: entityId } };
  }
  return null;
}

/**
 * Everything the viewer can tag an image with: what they can mention (people,
 * places, quests, notes, enemies for GMs) and achievements. RLS scopes every
 * list, so a hidden entity is neither offered nor named.
 */
@Injectable({ providedIn: 'root' })
export class TagTargetService {
  private auth = inject(AuthService);
  private mentions = inject(MentionService);
  private realtime = inject(RealtimeService);

  private targets$: Observable<TagTarget[]>;


  getTargets(): Observable<TagTarget[]> {
    if (!this.targets$) {
      const achievements$ = this.realtime.watch<{ id: string; name: string }>(
        'achievements',
        query => query.select('id, name'),
        'tag-targets:achievements',
      ).pipe(
        catchError(() => of([])),
        map(rows => rows.map((row): TagTarget => ({ entityType: 'achievement', entityId: row.id, name: row.name ?? '' }))),
      );
      // A historic event has no name: the start of its text stands in for one
      const events$ = this.realtime.watch<{ id: string; content: string | null }>(
        'historic_events',
        query => query.select('id, content'),
        'tag-targets:historic_events',
      ).pipe(
        catchError(() => of([])),
        map(rows => rows.map((row): TagTarget => ({
          entityType: 'historic_event',
          entityId: row.id,
          name: shorten(markdownToPlainText(row.content ?? '')) || 'Ereignis',
          searchText: row.content ?? '',
        }))),
      );
      this.targets$ = combineLatest([this.mentions.getTargets(), achievements$, events$, this.auth.user$]).pipe(
        map(([mentionTargets, achievements, events, user]) => [
          ...mentionTargets.map((t): TagTarget => ({
            entityType: t.entityType,
            entityId: t.entityId,
            // RLS does not hide a person's surname, so it is cut here.
            name: t.entityType === 'person' ? visibleName(user, { name: t.name, owner: t.owner }) : t.name,
            searchText: t.searchText,
          })),
          ...achievements,
          ...events,
        ].sort((a, b) => a.name.localeCompare(b.name))),
        shareReplay({ bufferSize: 1, refCount: true }),
      );
    }
    return this.targets$;
  }


  /** Targets by `type:id`, to name the tags of an image. */
  getTargetMap(): Observable<Map<string, TagTarget>> {
    return this.getTargets().pipe(
      map(targets => new Map(targets.map(t => [tagKey(t.entityType, t.entityId), t]))),
    );
  }
}

export function tagKey(entityType: ImageEntityType, entityId: string): string {
  return `${entityType}:${entityId}`;
}


/** The first 40 characters of a text, cut with an ellipsis. */
function shorten(text: string): string {
  const trimmed = text.trim();
  return trimmed.length > 40 ? `${trimmed.slice(0, 40).trimEnd()}…` : trimmed;
}
