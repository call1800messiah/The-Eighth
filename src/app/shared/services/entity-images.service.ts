import { Injectable, inject } from '@angular/core';
import type { Params } from '@angular/router';
import { Observable, from, of } from 'rxjs';
import { catchError, map, retry, scan, startWith, switchMap } from 'rxjs/operators';

import type { GalleryImage } from '../../core/models/gallery-image';
import { ImageEntityType, ImageKind } from '../../core/models/image';
import { DEFAULT_FILTER, GalleryFilter, galleryQueryParams } from '../../core/models/gallery-filter';
import { GalleryService } from '../../core/services/gallery.service';
import { PopoverService } from '../../core/services/popover.service';
import { UploadImagesComponent, UploadImagesProps } from '../components/upload-images/upload-images.component';

/** How many images an entity's page shows; the gallery has the rest. */
export const ENTITY_IMAGES_SHOWN = 12;

/** The kind an image added on an entity's page gets. */
const KIND_FOR: Partial<Record<ImageEntityType, ImageKind>> = {
  person: 'scene',
  place: 'location',
  quest: 'scene',
  enemy: 'portrait',
  note: 'other',
};

export interface EntityImages {
  images: GalleryImage[];
  /** More images than shown. */
  more: boolean;
}

export interface AllEntityImages {
  images: GalleryImage[];
  failed: boolean;
}

/**
 * The images of one entity for its page (the old image strip and the new
 * image widget): display images first, then every image tagged with it.
 */
@Injectable({ providedIn: 'root' })
export class EntityImagesService {
  private gallery = inject(GalleryService);
  private popover = inject(PopoverService);

  /**
   * The Bilder tab includes every page, even when there are more than 200
   * images. `failed` tells a failed search from an entity without images; the
   * images loaded before it stay.
   */
  watchAll(type: ImageEntityType, id: string): Observable<AllEntityImages> {
    const filter = this.filter(type, id);
    return this.gallery.changes().pipe(
      retry({ delay: 5000 }),
      startWith(null),
      switchMap(() => from(this.loadAll(filter)).pipe(
        map(images => ({ images, failed: false })),
        catchError(() => of({ images: [], failed: true })),
      )),
      scan((last: AllEntityImages, next) => next.failed ? { ...next, images: last.images } : next),
    );
  }

  private async loadAll(filter: GalleryFilter): Promise<GalleryImage[]> {
    const images: GalleryImage[] = [];
    while (true) {
      const page = await this.gallery.search(filter, images.length, 200, { displayFirst: true });
      images.push(...page);
      if (page.length < 200) return images;
    }
  }

  watch(type: ImageEntityType, id: string): Observable<EntityImages> {
    const filter = this.filter(type, id);
    return this.gallery.changes().pipe(
      // The change watch errors when a refetch fails; subscribe again, or one
      // network blip would stop every image strip and widget for good.
      retry({ delay: 5000 }),
      startWith(null),
      // The database puts the display images first, however old they are.
      switchMap(() => from(this.gallery.search(filter, 0, ENTITY_IMAGES_SHOWN + 1, { displayFirst: true })).pipe(
        map(found => ({ images: found.slice(0, ENTITY_IMAGES_SHOWN), more: found.length > ENTITY_IMAGES_SHOWN })),
        // Per search: a failure shows nothing and the next change searches again.
        catchError(() => of({ images: [], more: false })),
      )),
    );
  }

  /** The gallery showing the same images: this entity, not its sub-places or sub-quests. */
  galleryParams(type: ImageEntityType, id: string): Params {
    return galleryQueryParams(this.filter(type, id));
  }

  /** Upload images tagged with the entity, as `kind` or the kind that fits the entity. */
  add(type: ImageEntityType, id: string, kind?: ImageKind): void {
    this.popover.showPopover<UploadImagesProps>('Bilder hinzufügen', UploadImagesComponent, {
      kind: kind ?? KIND_FOR[type] ?? 'other',
      tags: [{ entityType: type, entityId: id }],
    });
  }

  private filter(type: ImageEntityType, id: string): GalleryFilter {
    return { ...DEFAULT_FILTER, tags: [{ type, id }], children: false };
  }
}
