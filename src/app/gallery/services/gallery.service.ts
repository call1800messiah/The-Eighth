import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map, skip } from 'rxjs/operators';

import type { ImageLink } from '../../core/models/image';
import type { GalleryImage } from '../models/gallery-image';
import { GalleryFilter, searchArgs } from '../models/gallery-filter';
import { ApiService } from '../../core/services/api.service';
import { IMAGE_WIDTH, StorageService } from '../../core/services/storage.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';
import { readDate } from '../../core/calendar/date-columns';

/** Images per page of the gallery. */
export const GALLERY_PAGE = 60;

@Injectable({ providedIn: 'root' })
export class GalleryService {
  private api = inject(ApiService);
  private realtime = inject(RealtimeService);
  private storage = inject(StorageService);


  /** One page of the images matching the filter, as search_images() finds them for the viewer. */
  async search(filter: GalleryFilter, offset: number, limit = GALLERY_PAGE): Promise<GalleryImage[]> {
    const { data, error } = await this.api.rpc('search_images' as any, searchArgs(filter, offset, limit) as any) as { data: any[]; error: any };
    if (error) {
      console.error('Image search error:', error);
      throw error;
    }
    return (data ?? []).map(row => this.transform(row));
  }


  /**
   * Fires when images, their links, or who sees them change, so an open
   * gallery can search again. A tag's entity becoming visible can reveal a
   * link too, hence the entity types as access types.
   */
  changes(): Observable<void> {
    return this.realtime.watch<any>(
      'images',
      query => query.select('id').limit(1),
      'gallery-changes',
      ['image_links'],
      ['person', 'place', 'quest', 'note', 'enemy', 'achievement'],
    ).pipe(
      // The first emission is the initial read, not a change
      skip(1),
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
