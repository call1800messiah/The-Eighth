import { ChangeDetectionStrategy, Component, EventEmitter, Input, Output, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';

import { IconComponent } from '../../icon/icon.component';
import { ImageFallbackDirective } from '../../directives/image-fallback.directive';
import { imageLabel } from '../../utils/image-label';
import type { PanelForm } from '../../models';
import type { GalleryImage } from '../../../core/models/gallery-image';
import { DEFAULT_FILTER, GalleryFilter } from '../../../core/models/gallery-filter';
import { ROLE_LABELS, type ImageEntityType, type ImageKind } from '../../../core/models/image';
import { GalleryService } from '../../../core/services/gallery.service';
import { ImageService } from '../../../core/services/image.service';
import { PanelService } from '../../../core/services/panel.service';
import { ConfigService } from '../../../core/services/config.service';
import { EditImageComponent } from '../../components/edit-image/edit-image.component';
import type { EditImageProps } from '../../models/edit-image-props';
import type { ICropperSettings } from 'ngx-img-cropper';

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

/**
 * How a new upload is cropped: a portrait square, a banner in its own
 * ratio, an enemy's title image (the creature) upright 4:5, other title
 * images freely.
 */
export const cropFor = (props: ImagePickerProps): ICropperSettings => {
  if (props.role === 'portrait') {
    return ConfigService.imageSettings.person;
  }
  if (props.role === 'cover' && props.entityType === 'enemy') {
    return ConfigService.imageSettings.enemy;
  }
  return props.role === 'banner' ? ConfigService.imageSettings.banner : ConfigService.imageSettings.place;
};

const UPLOAD_TITLES: Record<PickerRole, string> = {
  portrait: 'Porträt hochladen',
  banner: 'Banner hochladen',
  cover: 'Titelbild hochladen',
};

const PICK_FAILED = 'Das Bild wurde nicht gesetzt.';
const REMOVE_FAILED = 'Das Bild wurde nicht entfernt.';
const LOAD_FAILED = 'Die Bilder konnten nicht geladen werden.';

/**
 * Chooses an entity's portrait, banner or title image, in the right panel
 * (opened in the panel): images tagged with the entity first, then
 * every other image of the kind. docs/design/components/ImagePicker.
 */
@Component({
  selector: 'ui-image-picker',
  imports: [ImageFallbackDirective, IconComponent, NgTemplateOutlet],
  templateUrl: './image-picker.component.html',
  styleUrl: './image-picker.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiImagePickerComponent implements PanelForm {
  private readonly gallery = inject(GalleryService);
  private readonly images = inject(ImageService);
  private readonly panel = inject(PanelService);

  @Output() closeForm = new EventEmitter<boolean>();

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
      this.closeForm.emit(true);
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
      this.closeForm.emit(true);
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

  /**
   * One form at a time in the panel: the picker closes, then the image form
   * opens, which crops the new file for the role and sets it.
   */
  upload(): void {
    const props = this.current();
    if (!props) {
      return;
    }
    this.closeForm.emit(false);
    this.panel.openForm<EditImageProps>(UPLOAD_TITLES[props.role], EditImageComponent, {
      target: { entityType: props.entityType, entityId: props.entityId, role: props.role, kind: uploadKind(props) },
      cropperSettings: cropFor(props),
    });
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
