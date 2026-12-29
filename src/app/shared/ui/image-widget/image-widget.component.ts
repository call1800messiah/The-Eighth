import { ChangeDetectionStrategy, Component, computed, inject, input, linkedSignal } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { of } from 'rxjs';
import { switchMap } from 'rxjs/operators';

import { IconComponent } from '../../icon/icon.component';
import { LightboxComponent } from '../../../gallery/components/lightbox/lightbox.component';
import { TagTargetService } from '../../../core/services/tag-target.service';
import { AllEntityImages, ENTITY_IMAGES_SHOWN, EntityImagesService } from '../../services/entity-images.service';
import { ImageFallbackDirective } from '../../directives/image-fallback.directive';
import { imageLabel } from '../../utils/image-label';
import type { GalleryImage } from '../../../core/models/gallery-image';
import type { ImageEntityType } from '../../../core/models/image';

/**
 * The images of a place, quest or note: a widget of up to 12 thumbnails with
 * a gallery link, or a strip of small ones on a note card. A thumbnail opens
 * the lightbox over the page, stepping through all of the entity's images.
 * Empty, it shows only "Bild hinzufügen" to someone who may add one, else
 * nothing.
 * docs/design/components/ImageWidget.
 */
@Component({
  selector: 'ui-image-widget',
  imports: [ImageFallbackDirective, IconComponent, LightboxComponent, RouterLink],
  templateUrl: './image-widget.component.html',
  styleUrl: './image-widget.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiImageWidgetComponent {
  private readonly entityImages = inject(EntityImagesService);
  private readonly tagTargets = inject(TagTargetService);

  readonly entityType = input.required<ImageEntityType>();
  readonly entityId = input.required<string>();
  readonly layout = input<'grid' | 'strip'>('grid');
  /** Decided by the page: who may attach images here. */
  readonly canAdd = input(false);

  // One value, so a new type and a new id never arrive as a stale pair.
  private readonly entity = computed(() => [this.entityType(), this.entityId()] as const);
  protected readonly result = toSignal(
    toObservable(this.entity).pipe(
      switchMap(([type, id]) => this.entityImages.watchAll(type, id)),
    ),
    { initialValue: { images: [], failed: false } as AllEntityImages },
  );
  protected readonly images = computed(() => this.result().images);
  protected readonly shown = computed(() => this.images().slice(0, ENTITY_IMAGES_SHOWN));

  /** By id: a change can move the open image, and the lightbox stays on it. Forgotten once the image is gone, or it would open again by itself. */
  private readonly openId = linkedSignal<GalleryImage[], string | null>({
    source: this.images,
    computation: (images, previous) => images.find(image => image.id === previous?.value)?.id ?? null,
  });
  protected readonly openIndex = computed(() => this.images().findIndex(image => image.id === this.openId()));
  /** Names for the tags in the lightbox, loaded once one is opened. */
  protected readonly targets = toSignal(
    toObservable(computed(() => this.openId() !== null)).pipe(
      switchMap(open => open ? this.tagTargets.getTargetMap() : of(null)),
    ),
    { initialValue: null },
  );
  protected readonly galleryParams = computed(() => this.entityImages.galleryParams(this.entityType(), this.entityId()));
  protected readonly label = imageLabel;

  open(image: GalleryImage | null): void {
    this.openId.set(image?.id ?? null);
  }

  add(): void {
    this.entityImages.add(this.entityType(), this.entityId());
  }
}
