import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { debounceTime, map, skip } from 'rxjs/operators';

import type { ImageLink } from '../models/image';
import type { GalleryImage } from '../models/gallery-image';
import { GalleryFilter, searchArgs } from '../models/gallery-filter';
import { ApiService } from './api.service';
import { IMAGE_WIDTH, StorageService } from './storage.service';
import { RealtimeService } from './supabase-realtime.service';
import { readDate } from '../calendar/date-columns';

/** Images per page of the gallery; search_images() returns at most 200 at once. */
export const GALLERY_PAGE = 60;

/** Changes within this many milliseconds (a bulk tag, an upload of several files) signal once. */
export const GALLERY_CHANGE_DELAY = 300;

@Injectable({ providedIn: 'root' })
export class GalleryService {
  private api = inject(ApiService);
  private realtime = inject(RealtimeService);
  private storage = inject(StorageService);


  /**
   * One page of the images matching the filter, as search_images() finds them
   * for the viewer. `displayFirst` puts the first tag's display images first.
   */
  async search(
    filter: GalleryFilter,
    offset: number,
    limit = GALLERY_PAGE,
    options: { displayFirst?: boolean } = {},
  ): Promise<GalleryImage[]> {
    const args = searchArgs(filter, offset, limit, !!options.displayFirst);
    const { data, error } = await this.api.rpc('search_images' as any, args as any) as { data: any[]; error: any };
    if (error) {
      console.error('Image search error:', error);
      throw error;
    }
    return (data ?? []).map(row => this.transform(row));
  }


  /**
   * Fires when images, their links, or who sees them change, so an open
   * gallery can search again. A tag's entity becoming visible can reveal a
   * link too, hence the entity types as access types. A burst of changes
   * fires once. The watch reads one id per change: RealtimeService has no
   * channel without a query, and that read costs next to nothing.
   */
  changes(): Observable<void> {
    return this.realtime.watch<any>(
      'images',
      query => query.select('id').limit(1),
      'gallery-changes',
      ['image_links'],
      ['person', 'place', 'quest', 'note', 'enemy', 'achievement', 'historic_event'],
    ).pipe(
      // The first emission is the initial read, not a change
      skip(1),
      debounceTime(GALLERY_CHANGE_DELAY),
      map(() => undefined),
    );
  }


  private transform(row: any): GalleryImage {
    const links: ImageLink[] = (row.links ?? []).map((l: any) => ({
      imageId: row.id,
      entityType: l.entity_type,
      entityId: l.entity_id,
      role: l.role,
    }));
    return {
      id: row.id,
      storagePath: row.storage_path,
      width: row.width ?? null,
      height: row.height ?? null,
      kind: row.kind,
      caption: row.caption ?? '',
      altText: row.alt_text ?? '',
      credit: row.credit ?? '',
      date: readDate(row.in_game_day, row.in_game_precision),
      owner: row.owner_id,
      createdAt: new Date(row.created_at),
      shared: !!row.shared,
      links,
      url: this.storage.getPublicURL(row.storage_path),
      thumbUrl: this.storage.getImageURL(row.storage_path, IMAGE_WIDTH.thumb),
      largeUrl: this.storage.getImageURL(row.storage_path, IMAGE_WIDTH.large),
    };
  }
}
