import {
  Component, computed, EventEmitter, HostListener, Input, OnChanges, Output, ChangeDetectionStrategy, ChangeDetectorRef, inject,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';

import type { DisplayRole, ImageEntityType, ImageRole } from '../../../core/models/image';
import type { GalleryImage } from '../../../core/models/gallery-image';
import type { AccessControlledItem } from '../../../core/models/access-controlled-item';
import { KIND_LABEL_SINGULAR, ROLE_LABELS } from '../../../core/models/image';
import { AuthService } from '../../../core/services/auth.service';
import { ImageService } from '../../../core/services/image.service';
import { PopoverService } from '../../../core/services/popover.service';
import { UserService } from '../../../core/services/user.service';
import { TAG_TYPE_LABELS, TagTarget, tagKey, tagRoute } from '../../../core/services/tag-target.service';
import { DeleteImageComponent } from '../../../shared/components/delete-image/delete-image.component';
import { InGameDateComponent } from '../../../shared/components/in-game-date/in-game-date.component';
import { MarkdownComponent } from '../../../shared/components/markdown/markdown.component';
import { TagPickerComponent } from '../../../shared/components/tag-picker/tag-picker.component';
import { ImageFallbackDirective } from '../../../shared/directives/image-fallback.directive';
import { IconComponent } from '../../../shared/icon/icon.component';
import { UiAccessComponent } from '../../../shared/ui/access/access.component';
import { imageLabel } from '../../../shared/utils/image-label';
import { EditImageMetaComponent, EditImageMetaProps } from '../edit-image-meta/edit-image-meta.component';
import { BodyLayerDirective } from '../../../shared/directives/body-layer.directive';

/** The display roles an entity of each type has. */
export const DISPLAY_ROLES: Partial<Record<ImageEntityType, DisplayRole[]>> = {
  person: ['portrait', 'banner'],
  place: ['cover'],
  enemy: ['cover'],
  achievement: ['icon'],
};

/** How far a finger must travel sideways, in px, to turn to the next image. */
const SWIPE = 50;

/** One entity the image is linked to, with every role it has there. */
export interface TagRow {
  entityType: ImageEntityType;
  entityId: string;
  target: TagTarget;
  roles: ImageRole[];
  route: ReturnType<typeof tagRoute>;
}

/**
 * One image, large, over the page it was opened on, with what is known about
 * it. Arrow keys and swipes step through that page's images, Escape closes.
 * Its owner and GMs tag it, edit its details, share and delete it; GMs also
 * make it an entity's display image.
 */
@Component({
  selector: 'app-lightbox',
  templateUrl: './lightbox.component.html',
  styleUrls: ['./lightbox.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  // Full screen, over the shell too.
  hostDirectives: [BodyLayerDirective],
  imports: [
    DatePipe, IconComponent, ImageFallbackDirective, InGameDateComponent, MarkdownComponent, RouterLink,
    TagPickerComponent, UiAccessComponent,
  ],
})
export class LightboxComponent implements OnChanges {
  private auth = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);
  private imageService = inject(ImageService);
  private popover = inject(PopoverService);
  private users = toSignal(inject(UserService).getUsers(), { initialValue: [] });
  private names = computed(() => new Map(this.users().map(user => [user.id, user.name])));

  @Input() images: GalleryImage[] = [];
  @Input() index = 0;
  /** There are more images than loaded so far. */
  @Input() more = false;
  @Input() targets: Map<string, TagTarget> | null = null;
  @Output() indexChange = new EventEmitter<number>();
  @Output() closed = new EventEmitter<void>();
  /** Asks for more images when the last loaded one is shown. */
  @Output() nearEnd = new EventEmitter<void>();

  readonly label = imageLabel;
  kindLabels = KIND_LABEL_SINGULAR;
  roleLabels = ROLE_LABELS;
  typeLabels = TAG_TYPE_LABELS;
  displayRoles = DISPLAY_ROLES;
  busy = false;
  error: string | null = null;
  private lastItem: AccessControlledItem | null = null;
  private touch: { x: number; y: number } | null = null;


  get image(): GalleryImage | undefined {
    return this.images[this.index];
  }


  /** The owner and GMs tag an image and edit its details; the database checks it again. */
  get canEdit(): boolean {
    const user = this.auth.user;
    return !!user && !!this.image && (user.isGM || user.id === this.image.owner);
  }


  /** The image as the access indicator takes it: shared on its own, apart from its entities. */
  get item(): AccessControlledItem {
    const { id, owner } = this.image!;
    // The same object while the image is the same, so the indicator is not re-read on every check.
    if (this.lastItem?.id !== id || this.lastItem.owner !== owner) {
      this.lastItem = { access: [], collection: 'images', id, owner };
    }
    return this.lastItem;
  }


  uploader(image: GalleryImage): string {
    return this.names().get(image.owner) ?? '';
  }


  /**
   * Display roles and maps belong to the entity, not the image: the database
   * lets its owner or a GM change them (GMs only for enemies and events). The
   * gallery does not know the entity's owner, so it offers them to GMs; a
   * player sets their own person's portrait on its page.
   */
  get canManageRoles(): boolean {
    return !!this.auth.user?.isGM;
  }


  /** A GM removes any link; the image's owner removes its tag (a display role stays). */
  canRemove(row: TagRow): boolean {
    return this.canManageRoles || (this.canEdit && row.roles.includes('depicts'));
  }


  ngOnChanges(): void {
    this.error = null;
    if (this.index >= this.images.length - 1) {
      this.nearEnd.emit();
    }
  }


  @HostListener('document:keydown', ['$event'])
  keydown(event: KeyboardEvent): void {
    // A dialog on top, typing in a field (a tag, a caption) or an open list is not navigation
    const target = event.target as HTMLElement | null;
    if (this.popover.isPopoverVisible$.value
      || target && ['INPUT', 'TEXTAREA', 'SELECT', 'OPTION'].includes(target.tagName) || target?.isContentEditable) {
      return;
    }
    if (event.key === 'Escape') {
      // Handled: the panel behind the lightbox stays as it is.
      event.preventDefault();
      this.closed.emit();
    } else if (event.key === 'ArrowLeft') {
      this.step(-1);
    } else if (event.key === 'ArrowRight') {
      this.step(1);
    }
  }


  step(delta: number): void {
    const next = this.index + delta;
    if (next >= 0 && next < this.images.length) {
      this.indexChange.emit(next);
    }
  }


  touchStart(event: TouchEvent): void {
    // A second finger zooms; that is no swipe.
    const [finger, second] = Array.from(event.touches);
    this.touch = second ? null : { x: finger.clientX, y: finger.clientY };
  }


  touchEnd(event: TouchEvent): void {
    const start = this.touch;
    this.touch = null;
    if (!start || event.touches.length) {
      return;
    }
    const dx = event.changedTouches[0].clientX - start.x;
    const dy = event.changedTouches[0].clientY - start.y;
    if (Math.abs(dx) >= SWIPE && Math.abs(dx) > Math.abs(dy)) {
      this.step(dx < 0 ? 1 : -1);
    }
  }


  /**
   * The entities the image is linked to, one row each with all its roles.
   * A link to an entity the viewer cannot name is left out.
   */
  rows(image: GalleryImage): TagRow[] {
    const rows = new Map<string, TagRow>();
    for (const link of image.links) {
      const key = tagKey(link.entityType, link.entityId);
      const target = this.targets?.get(key);
      if (!target) {
        continue;
      }
      const row = rows.get(key) ?? {
        entityType: link.entityType,
        entityId: link.entityId,
        target,
        roles: [],
        route: tagRoute(link.entityType, link.entityId),
      };
      row.roles.push(link.role);
      rows.set(key, row);
    }
    return [...rows.values()];
  }


  /** The roles the image has there beside the plain tag, as pills. */
  rolesOf(row: TagRow): string[] {
    return row.roles.map(r => this.roleLabels[r]).filter(Boolean);
  }


  /** Display roles the row's entity has and the image does not hold there yet. */
  rolesToSet(row: TagRow): DisplayRole[] {
    return (this.displayRoles[row.entityType] ?? []).filter(role => !row.roles.includes(role));
  }


  tagKeys(image: GalleryImage): string[] {
    return image.links.map(l => tagKey(l.entityType, l.entityId));
  }


  async addTag(target: TagTarget): Promise<void> {
    const image = this.image;
    if (image) {
      await this.run(() => this.imageService.tagImages([image.id], [{ entityType: target.entityType, entityId: target.entityId }]));
    }
  }


  /**
   * Unlinks the image from the entity in every role the viewer may change:
   * the tag, and for a GM also display roles and maps.
   */
  async removeRow(row: TagRow): Promise<void> {
    const image = this.image;
    if (!image) {
      return;
    }
    await this.run(async () => {
      for (const role of row.roles) {
        if (role === 'depicts') {
          await this.imageService.untagImages([image.id], row.entityType, row.entityId);
        } else if (!this.canManageRoles) {
          continue;
        } else if (role === 'map') {
          await this.imageService.unlink(image.id, row.entityType, row.entityId, 'map');
        } else {
          await this.imageService.clearDisplayImage(row.entityType, row.entityId, role);
        }
      }
    });
  }


  async setRole(row: TagRow, role: DisplayRole): Promise<void> {
    const image = this.image;
    if (image) {
      await this.run(() => this.imageService.setDisplayImage(row.entityType, row.entityId, role, image.id));
    }
  }


  edit(): void {
    if (this.image) {
      this.popover.showPopover<EditImageMetaProps>('Bild bearbeiten', EditImageMetaComponent, { image: this.image });
    }
  }


  remove(): void {
    if (this.image) {
      this.popover.showPopover('Bild löschen', DeleteImageComponent, { image: this.image });
    }
  }


  /** A write; the gallery searches again on the change, so nothing is updated here. */
  private async run(write: () => Promise<void>): Promise<void> {
    this.busy = true;
    this.error = null;
    try {
      await write();
    } catch (error) {
      this.error = error instanceof Error && error.message ? error.message : 'Das hat nicht geklappt.';
    } finally {
      this.busy = false;
      this.cdr.markForCheck();
    }
  }
}
