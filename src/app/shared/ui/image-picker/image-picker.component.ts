import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { IconComponent } from '../../icon/icon.component';
import { EntityImagesService } from '../../services/entity-images.service';
import { ImageFallbackDirective } from '../../directives/image-fallback.directive';
import { imageLabel } from '../../utils/image-label';
import type { PopoverChild } from '../../models';
import type { GalleryImage } from '../../../core/models/gallery-image';
import { DEFAULT_FILTER, GalleryFilter } from '../../../core/models/gallery-filter';
import { ROLE_LABELS, type ImageEntityType, type ImageKind } from '../../../core/models/image';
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

/** The title image of an enemy shows the creature itself, so it is chosen among the portraits. */
const kindsFor = (props: ImagePickerProps): ImageKind[] =>
  props.role === 'cover' && props.entityType === 'enemy' ? KINDS.portrait : KINDS[props.role];

const COVER_KINDS: Partial<Record<ImageEntityType, ImageKind>> = { place: 'location', enemy: 'portrait' };

/** The kind a new upload is stored as. */
const uploadKind = (props: ImagePickerProps): ImageKind =>
  props.role === 'cover' ? COVER_KINDS[props.entityType] ?? 'scene' : props.role;

const PICK_FAILED = 'Das Bild wurde nicht gesetzt.';
const REMOVE_FAILED = 'Das Bild wurde nicht entfernt.';
const LOAD_FAILED = 'Die Bilder konnten nicht geladen werden.';

/**
 * Chooses an entity's portrait, banner or title image, in the right panel
 * (opened through PopoverService): images tagged with the entity first, then
 * every other image of the kind. docs/design/components/ImagePicker.
 */
@Component({
  selector: 'ui-image-picker',
  imports: [ImageFallbackDirective, IconComponent, NgTemplateOutlet],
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
  protected readonly tagged = signal<GalleryImage[]>([]);
  private readonly others = signal<GalleryImage[]>([]);
  protected readonly more = signal(false);
  protected readonly busy = signal(false);
  protected readonly loading = signal(false);
  protected readonly error = signal<string | null>(null);
  protected readonly untagged = computed(() => {
    const seen = new Set(this.tagged().map(image => image.id));
    return this.others().filter(image => !seen.has(image.id));
  });
  protected readonly roleLabels = ROLE_LABELS;
  protected readonly portrait = computed(() => this.current()?.role === 'portrait');
  protected readonly label = imageLabel;

  async pick(image: GalleryImage): Promise<void> {
    const props = this.current();
    if (!props || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.images.setDisplayImage(props.entityType, props.entityId, props.role, image.id);
      this.dismissPopover.emit(true);
    } catch (error) {
      // ImageService throws an Error with a message for the user (a hidden
      // image already set); a database error is a plain object.
      this.error.set(error instanceof Error ? error.message : PICK_FAILED);
    } finally {
      this.busy.set(false);
    }
  }

  /** Unlinks the current image; it stays in the gallery. */
  async remove(): Promise<void> {
    const props = this.current();
    if (!props || this.busy()) {
      return;
    }
    this.busy.set(true);
    this.error.set(null);
    try {
      await this.images.clearDisplayImage(props.entityType, props.entityId, props.role);
      this.dismissPopover.emit(true);
    } catch (error) {
      console.error('Removing the display image failed', error);
      this.error.set(REMOVE_FAILED);
    } finally {
      this.busy.set(false);
    }
  }

  async loadMore(): Promise<void> {
    const props = this.current();
    if (!props || this.loading()) {
      return;
    }
    this.loading.set(true);
    try {
      const page = await this.gallery.search(this.filter(props, false), this.others().length, PICKER_PAGE);
      this.others.update(others => [...others, ...page]);
      this.more.set(page.length === PICKER_PAGE);
    } catch (error) {
      console.error('Loading more images failed', error);
      this.error.set(LOAD_FAILED);
    } finally {
      this.loading.set(false);
    }
  }

  /** One form at a time in the panel: the picker closes, then the upload form opens. */
  upload(): void {
    const props = this.current();
    if (!props) {
      return;
    }
    this.dismissPopover.emit(false);
    this.entityImages.add(props.entityType, props.entityId, uploadKind(props));
  }

  private async load(): Promise<void> {
    const props = this.current();
    if (!props) {
      return;
    }
    this.loading.set(true);
    this.error.set(null);
    try {
      const [tagged, others] = await Promise.all([
        this.gallery.search(this.filter(props, true), 0, PICKER_PAGE, { displayFirst: true }),
        this.gallery.search(this.filter(props, false), 0, PICKER_PAGE),
      ]);
      this.tagged.set(tagged);
      this.others.set(others);
      this.more.set(others.length === PICKER_PAGE);
    } catch (error) {
      console.error('Loading the images failed', error);
      this.error.set(LOAD_FAILED);
    } finally {
      this.loading.set(false);
    }
  }

  private filter(props: ImagePickerProps, tagged: boolean): GalleryFilter {
    return {
      ...DEFAULT_FILTER,
      kinds: kindsFor(props),
      tags: tagged ? [{ type: props.entityType, id: props.entityId }] : [],
      children: false,
    };
  }
}
