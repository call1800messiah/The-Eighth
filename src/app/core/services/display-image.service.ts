import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { RealtimeService } from './supabase-realtime.service';
import { DisplayImages, DisplayRole, ImageEntityType } from '../models/image';

/** Reads the display images (portrait, banner, cover, icon) of all entities of one type. */
@Injectable({ providedIn: 'root' })
export class DisplayImageService {
  private realtime = inject(RealtimeService);

  /** Display images of every visible entity of the type, keyed by entity id. */
  watch(entityType: ImageEntityType): Observable<Map<string, DisplayImages>> {
    return this.realtime
      .watch(
        'entity_display_images' as any,
        (q: any) => q.eq('entity_type', entityType),
        `display-images-${entityType}`,
        ['image_links', 'images'],
      )
      .pipe(
        map((rows: any[]) => {
          const result = new Map<string, DisplayImages>();
          for (const row of rows) {
            const images = result.get(row.entity_id) ?? {};
            images[row.role as DisplayRole] = {
              imageId: row.image_id,
              path: row.storage_path,
              width: row.width,
              height: row.height,
            };
            result.set(row.entity_id, images);
          }
          return result;
        }),
      );
  }
}
