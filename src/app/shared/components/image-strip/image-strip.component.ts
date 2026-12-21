import { Component, ChangeDetectionStrategy, ChangeDetectorRef, DestroyRef, Input, OnChanges, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Params } from '@angular/router';
import { Subject } from 'rxjs';
import { switchMap } from 'rxjs/operators';

import type { GalleryImage } from '../../../core/models/gallery-image';
import { ImageEntityType } from '../../../core/models/image';
import { ENTITY_IMAGES_SHOWN, EntityImagesService } from '../../services/entity-images.service';
import { imageLabel } from '../../utils/image-label';

/** How many images the strip shows; the gallery has the rest. */
export const STRIP_SIZE = ENTITY_IMAGES_SHOWN;

/**
 * Old pages' images of an entity; the new one is `ui-image-widget`. Both
 * read EntityImagesService: the entity's display images first, then every
 * image tagged with it, linking to the gallery filtered on it. Images added
 * here are tagged with the entity.
 */
@Component({
  selector: 'app-image-strip',
  templateUrl: './image-strip.component.html',
  styleUrls: ['./image-strip.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class ImageStripComponent implements OnChanges {
  private cdr = inject(ChangeDetectorRef);
  private entityImages = inject(EntityImagesService);

  @Input() entityType: ImageEntityType;
  @Input() entityId: string;
  images: GalleryImage[] = [];
  /** More images than the strip shows. */
  more = false;
  galleryParams: Params = {};
  private entity$ = new Subject<[ImageEntityType, string]>();

  constructor() {
    this.entity$.pipe(
      switchMap(([type, id]) => this.entityImages.watch(type, id)),
      takeUntilDestroyed(inject(DestroyRef)),
    ).subscribe(({ images, more }) => {
      this.images = images;
      this.more = more;
      this.cdr.markForCheck();
    });
  }

  ngOnChanges(): void {
    if (!this.entityType || !this.entityId) {
      return;
    }
    this.galleryParams = this.entityImages.galleryParams(this.entityType, this.entityId);
    this.entity$.next([this.entityType, this.entityId]);
  }

  add(): void {
    this.entityImages.add(this.entityType, this.entityId);
  }

  /** The gallery filtered on the entity, opened on this image. */
  openParams(image: GalleryImage): Params {
    return { ...this.galleryParams, open: image.id };
  }

  label(image: GalleryImage): string {
    return imageLabel(image);
  }
}
