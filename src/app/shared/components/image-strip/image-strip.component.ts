import { Component, ChangeDetectionStrategy, ChangeDetectorRef, DestroyRef, Input, OnChanges, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import type { Params } from '@angular/router';

import type { GalleryImage } from '../../../core/models/gallery-image';
import { ImageEntityType, ImageKind, KIND_LABEL_SINGULAR } from '../../../core/models/image';
import { DEFAULT_FILTER, galleryQueryParams } from '../../../core/models/gallery-filter';
import { GalleryService } from '../../../core/services/gallery.service';
import { PopoverService } from '../../../core/services/popover.service';
import { UploadImagesComponent, UploadImagesProps } from '../upload-images/upload-images.component';
import { markdownToPlainText } from '../../markdown/mentions';

/** How many images the strip shows; the gallery has the rest. */
export const STRIP_SIZE = 12;

/** The kind an image added on an entity's page gets. */
const KIND_FOR: Partial<Record<ImageEntityType, ImageKind>> = {
  person: 'scene',
  place: 'location',
  quest: 'scene',
  enemy: 'portrait',
  note: 'other',
};

/**
 * The images of an entity on its page: its display images first, then every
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
export class ImageStripComponent implements OnInit, OnChanges {
  private cdr = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);
  private gallery = inject(GalleryService);
  private popover = inject(PopoverService);

  @Input() entityType: ImageEntityType;
  @Input() entityId: string;

  images: GalleryImage[] = [];
  /** More images than the strip shows. */
  more = false;
  galleryParams: Params = {};
  private generation = 0;


  ngOnInit(): void {
    this.gallery.changes().pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.load());
  }


  ngOnChanges(): void {
    this.galleryParams = galleryQueryParams({ ...DEFAULT_FILTER, tags: [{ type: this.entityType, id: this.entityId }] });
    this.load();
  }


  add(): void {
    this.popover.showPopover<UploadImagesProps>('Bilder hinzufügen', UploadImagesComponent, {
      kind: KIND_FOR[this.entityType] ?? 'other',
      tags: [{ entityType: this.entityType, entityId: this.entityId }],
    });
  }


  /** The gallery filtered on the entity, opened on this image. */
  openParams(image: GalleryImage): Params {
    return { ...this.galleryParams, open: image.id };
  }


  label(image: GalleryImage): string {
    return image.altText || markdownToPlainText(image.caption) || KIND_LABEL_SINGULAR[image.kind];
  }


  /** Whether the image is one of this entity's display images (portrait, banner, cover, icon). */
  private isDisplayImage(image: GalleryImage): boolean {
    return image.links.some(l => l.entityType === this.entityType && l.entityId === this.entityId && l.role !== 'depicts');
  }


  private async load(): Promise<void> {
    if (!this.entityType || !this.entityId) {
      return;
    }
    const generation = ++this.generation;
    try {
      const found = await this.gallery.search(
        { ...DEFAULT_FILTER, tags: [{ type: this.entityType, id: this.entityId }], children: false },
        0,
        STRIP_SIZE + 1,
      );
      if (generation !== this.generation) {
        return;
      }
      this.more = found.length > STRIP_SIZE;
      // Stable: display images keep their order among themselves, as do the rest
      this.images = found.slice(0, STRIP_SIZE)
        .map((image, i) => ({ image, i, display: this.isDisplayImage(image) }))
        .sort((a, b) => Number(b.display) - Number(a.display) || a.i - b.i)
        .map(({ image }) => image);
    } catch {
      if (generation === this.generation) {
        this.images = [];
        this.more = false;
      }
    } finally {
      this.cdr.markForCheck();
    }
  }
}
