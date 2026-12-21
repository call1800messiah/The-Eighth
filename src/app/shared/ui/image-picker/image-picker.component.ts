import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';

import { IconComponent } from '../../icon/icon.component';
import { EntityImagesService } from '../../services/entity-images.service';
import { cssUrl } from '../../utils/css-url';
import { imageLabel } from '../../utils/image-label';
import type { PopoverChild } from '../../models';
import type { GalleryImage } from '../../../core/models/gallery-image';
import { DEFAULT_FILTER, GalleryFilter } from '../../../core/models/gallery-filter';
import type { ImageEntityType, ImageKind } from '../../../core/models/image';
import { GalleryService } from '../../../core/services/gallery.service';
import { ImageService } from '../../../core/services/image.service';

export const PICKER_PAGE = 24;

export type PickerRole = 'portrait' | 'banner' | 'cover';

export interface ImagePickerProps {
  entityType: ImageEntityType;
  entityId: string;
  role: PickerRole;
  /** The image the entity shows now, ringed. */
  currentId?: string;
}

const KINDS: Record<PickerRole, ImageKind[]> = {
  portrait: ['portrait'],
  banner: ['location', 'scene', 'banner'],
  cover: ['location', 'scene', 'banner'],
};

/**
 * Chooses an entity's portrait, banner or title image, in the right panel
 * (opened through PopoverService): images tagged with the entity first, then
 * every other image of the kind. docs/design/components/ImagePicker.
 */
@Component({
  selector: 'ui-image-picker',
  imports: [IconComponent],
  templateUrl: './image-picker.component.html',
  styleUrl: './image-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiImagePickerComponent implements PopoverChild {
  private readonly gallery = inject(GalleryService);
  private readonly images = inject(ImageService);
  private readonly entityImages = inject(EntityImagesService);

  @Output() dismissPopover = new EventEmitter<boolean>();

  /** Set by the panel when it opens the picker. */
  @Input() set props(props: ImagePickerProps) {
    this.current.set(props);
    void this.load();
  }

  protected readonly current = signal<ImagePickerProps | null>(null);
  private readonly tagged = signal<GalleryImage[]>([]);
  private readonly others = signal<GalleryImage[]>([]);
  protected readonly more = signal(false);
  protected readonly busy = signal(false);
  protected readonly tiles = computed(() => {
    const seen = new Set(this.tagged().map(image => image.id));
    return [...this.tagged(), ...this.others().filter(image => !seen.has(image.id))];
  });
  protected readonly portrait = computed(() => this.current()?.role === 'portrait');
  protected readonly label = imageLabel;
  protected readonly cssUrl = cssUrl;

  async pick(image: GalleryImage): Promise<void> {
    const props = this.current();
    if (!props || this.busy()) {
      return;
    }
    this.busy.set(true);
    try {
      await this.images.setDisplayImage(props.entityType, props.entityId, props.role, image.id);
      this.dismissPopover.emit(true);
    } finally {
      this.busy.set(false);
    }
  }

  async loadMore(): Promise<void> {
    const props = this.current();
    if (!props) {
      return;
    }
    const page = await this.gallery.search(this.filter(props, false), this.others().length, PICKER_PAGE);
    this.others.update(others => [...others, ...page]);
    this.more.set(page.length === PICKER_PAGE);
  }

  /** One form at a time in the panel: the picker closes, then the upload form opens. */
  upload(): void {
    const props = this.current();
    if (!props) {
      return;
    }
    this.dismissPopover.emit(false);
    this.entityImages.add(props.entityType, props.entityId, KINDS[props.role][0]);
  }

  private async load(): Promise<void> {
    const props = this.current();
    if (!props) {
      return;
    }
    const [tagged, others] = await Promise.all([
      this.gallery.search(this.filter(props, true), 0, PICKER_PAGE, { displayFirst: true }),
      this.gallery.search(this.filter(props, false), 0, PICKER_PAGE),
    ]);
    this.tagged.set(tagged);
    this.others.set(others);
    this.more.set(others.length === PICKER_PAGE);
  }

  private filter(props: ImagePickerProps, tagged: boolean): GalleryFilter {
    return {
      ...DEFAULT_FILTER,
      kinds: KINDS[props.role],
      tags: tagged ? [{ type: props.entityType, id: props.entityId }] : [],
      children: false,
    };
  }
}
