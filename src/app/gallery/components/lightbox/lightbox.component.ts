import {
  Component, EventEmitter, HostListener, Input, OnChanges, Output, ChangeDetectionStrategy,
} from '@angular/core';
import { faChevronLeft, faChevronRight, faXmark } from '@fortawesome/free-solid-svg-icons';

import type { ImageLink, ImageRole } from '../../../core/models/image';
import type { GalleryImage } from '../../models/gallery-image';
import { KIND_LABELS } from '../../models/gallery-filter';
import { TAG_TYPE_LABELS, TagTarget, tagKey, tagRoute } from '../../../core/services/tag-target.service';

export const ROLE_LABELS: Record<ImageRole, string> = {
  depicts: '',
  portrait: 'Porträt',
  banner: 'Banner',
  cover: 'Titelbild',
  icon: 'Symbol',
  map: 'Karte',
};

/** One image of the gallery, large, with what is known about it. Arrow keys step, Escape closes. */
@Component({
  selector: 'app-lightbox',
  templateUrl: './lightbox.component.html',
  styleUrls: ['./lightbox.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class LightboxComponent implements OnChanges {
  @Input() images: GalleryImage[] = [];
  @Input() index = 0;
  @Input() targets: Map<string, TagTarget> | null = null;
  @Output() indexChange = new EventEmitter<number>();
  @Output() closed = new EventEmitter<void>();
  /** Asks for more images when the last loaded one is shown. */
  @Output() nearEnd = new EventEmitter<void>();

  faChevronLeft = faChevronLeft;
  faChevronRight = faChevronRight;
  faXmark = faXmark;
  kindLabels = KIND_LABELS;
  roleLabels = ROLE_LABELS;
  typeLabels = TAG_TYPE_LABELS;


  get image(): GalleryImage | undefined {
    return this.images[this.index];
  }


  ngOnChanges(): void {
    if (this.index >= this.images.length - 1) {
      this.nearEnd.emit();
    }
  }


  @HostListener('document:keydown', ['$event'])
  keydown(event: KeyboardEvent): void {
    // Typing in a field (a tag, a caption) is not navigation
    const target = event.target as HTMLElement | null;
    if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) || target?.isContentEditable) {
      return;
    }
    if (event.key === 'Escape') {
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


  /** The tags the viewer may see, named; a link to an entity they cannot name is left out. */
  tags(image: GalleryImage): { link: ImageLink; target: TagTarget; route: ReturnType<typeof tagRoute> }[] {
    return image.links
      .map(link => ({ link, target: this.targets?.get(tagKey(link.entityType, link.entityId)) }))
      .filter((t): t is { link: ImageLink; target: TagTarget } => !!t.target)
      .map(t => ({ ...t, route: tagRoute(t.link.entityType, t.link.entityId) }));
  }
}
