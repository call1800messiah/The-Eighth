import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { switchMap } from 'rxjs/operators';

import { IconComponent } from '../../icon/icon.component';
import { EntityImagesService } from '../../services/entity-images.service';
import { cssUrl } from '../../utils/css-url';
import { imageLabel } from '../../utils/image-label';
import type { GalleryImage } from '../../../core/models/gallery-image';
import type { ImageEntityType } from '../../../core/models/image';

/**
 * The images of a place, quest or note: a widget of up to 12 thumbnails with
 * a gallery link, or a strip of small ones on a note card. Empty, it shows
 * only "Bild hinzufügen" to someone who may add one, else nothing.
 * docs/design/components/ImageWidget.
 */
@Component({
  selector: 'ui-image-widget',
  imports: [IconComponent, RouterLink],
  templateUrl: './image-widget.component.html',
  styleUrl: './image-widget.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiImageWidgetComponent {
  private readonly entityImages = inject(EntityImagesService);

  readonly entityType = input.required<ImageEntityType>();
  readonly entityId = input.required<string>();
  readonly layout = input<'grid' | 'strip'>('grid');
  /** Decided by the page: who may attach images here. */
  readonly canAdd = input(false);

  // One value, so a new type and a new id never arrive as a stale pair.
  private readonly entity = computed(() => [this.entityType(), this.entityId()] as const);
  protected readonly result = toSignal(
    toObservable(this.entity).pipe(
      switchMap(([type, id]) => this.entityImages.watch(type, id)),
    ),
    { initialValue: { images: [] as GalleryImage[], more: false } },
  );
  protected readonly galleryParams = computed(() => this.entityImages.galleryParams(this.entityType(), this.entityId()));
  protected readonly label = imageLabel;
  protected readonly cssUrl = cssUrl;

  openParams(image: GalleryImage) {
    return { ...this.galleryParams(), open: image.id };
  }

  add(): void {
    this.entityImages.add(this.entityType(), this.entityId());
  }
}
