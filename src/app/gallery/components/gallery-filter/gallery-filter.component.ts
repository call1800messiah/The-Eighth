import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import { faXmark } from '@fortawesome/free-solid-svg-icons';

import type { ImageKind } from '../../../core/models/image';
import {
  GalleryFilter, GallerySort, IMAGE_KINDS, KIND_LABELS, TagRef, Visibility,
} from '../../../core/models/gallery-filter';
import { TAG_TYPE_LABELS, TagTarget, tagKey } from '../../../core/services/tag-target.service';

/** The gallery's filters; every change emits a whole new filter. */
@Component({
  selector: 'app-gallery-filter',
  templateUrl: './gallery-filter.component.html',
  styleUrls: ['./gallery-filter.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class GalleryFilterComponent {
  @Input() filter: GalleryFilter;
  @Input() isGM = false;
  /** Names of the tags, by `type:id`. A tag missing here is hidden or deleted. */
  @Input() targets: Map<string, TagTarget> | null = null;
  @Output() filterChange = new EventEmitter<GalleryFilter>();

  faXmark = faXmark;
  kinds = IMAGE_KINDS;
  kindLabels = KIND_LABELS;
  typeLabels = TAG_TYPE_LABELS;


  get tagKeys(): string[] {
    return this.filter.tags.map(t => tagKey(t.type, t.id));
  }


  hasKind(kind: ImageKind): boolean {
    return this.filter.kinds.includes(kind);
  }


  toggleKind(kind: ImageKind): void {
    const kinds = this.hasKind(kind) ? this.filter.kinds.filter(k => k !== kind) : [...this.filter.kinds, kind];
    this.emit({ kinds });
  }


  addTag(target: TagTarget): void {
    this.emit({ tags: [...this.filter.tags, { type: target.entityType, id: target.entityId }] });
  }


  removeTag(tag: TagRef): void {
    this.emit({ tags: this.filter.tags.filter(t => t !== tag) });
  }


  tagName(tag: TagRef): string {
    return this.targets?.get(tagKey(tag.type, tag.id))?.name ?? 'Unbekannt';
  }


  setChildren(children: boolean): void {
    this.emit({ children });
  }


  setUntagged(untagged: boolean): void {
    this.emit({ untagged });
  }


  setVisibility(visibility: Visibility): void {
    this.emit({ visibility });
  }


  setSort(sort: GallerySort): void {
    this.emit({ sort });
  }


  private emit(change: Partial<GalleryFilter>): void {
    this.filterChange.emit({ ...this.filter, ...change });
  }
}
