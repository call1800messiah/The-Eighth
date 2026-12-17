import { Component, EventEmitter, HostListener, Input, OnInit, Output, ChangeDetectionStrategy, ChangeDetectorRef, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { faXmark } from '@fortawesome/free-solid-svg-icons';

import type { PopoverChild } from '../../models/popover-child';
import { IMAGE_KINDS, ImageEntityType, ImageKind, KIND_LABEL_SINGULAR } from '../../../core/models/image';
import { ImageService } from '../../../core/services/image.service';
import { TAG_TYPE_LABELS, TagTarget, TagTargetService, tagKey } from '../../../core/services/tag-target.service';

export interface UploadImagesProps {
  /** The kind new images get, suggested by where the upload started. */
  kind?: ImageKind;
  /** Tags every uploaded image gets, e.g. the entity whose page it started on. */
  tags?: { entityType: ImageEntityType; entityId: string }[];
  /** Files already chosen, e.g. dropped or pasted onto the gallery. */
  files?: File[];
}

type Status = 'waiting' | 'uploading' | 'done' | 'existing' | 'error';

interface Entry {
  file: File;
  status: Status;
  message?: string;
}

const RASTER = ['image/png', 'image/jpeg', 'image/gif', 'image/webp'];

/**
 * Uploads several images at once, picked, dropped or pasted, with one kind
 * and the same tags. A file that is already stored is not uploaded again:
 * the existing image gets the tags instead.
 */
@Component({
  selector: 'app-upload-images',
  templateUrl: './upload-images.component.html',
  styleUrls: ['./upload-images.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class UploadImagesComponent implements OnInit, PopoverChild {
  private cdr = inject(ChangeDetectorRef);
  private images = inject(ImageService);
  private tagTargets = inject(TagTargetService);

  @Input() props: UploadImagesProps = {};
  @Output() dismissPopover = new EventEmitter<boolean>();

  faXmark = faXmark;
  accept = RASTER.join(',');
  kinds = IMAGE_KINDS;
  kindLabels = KIND_LABEL_SINGULAR;
  typeLabels = TAG_TYPE_LABELS;
  kind: ImageKind = 'scene';
  tags: { entityType: ImageEntityType; entityId: string }[] = [];
  entries: Entry[] = [];
  busy = false;
  dragging = false;
  targets$: Observable<Map<string, TagTarget>> = this.tagTargets.getTargetMap();


  ngOnInit(): void {
    this.kind = this.props.kind ?? 'scene';
    this.tags = [...(this.props.tags ?? [])];
    this.add(this.props.files ?? []);
  }


  get tagKeys(): string[] {
    return this.tags.map(t => tagKey(t.entityType, t.entityId));
  }


  get waiting(): number {
    return this.entries.filter(e => e.status === 'waiting').length;
  }


  filesPicked(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.add(Array.from(input.files ?? []));
    input.value = '';
  }


  dragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging = true;
  }


  drop(event: DragEvent): void {
    event.preventDefault();
    this.dragging = false;
    this.add(Array.from(event.dataTransfer?.files ?? []));
  }


  /** A pasted image (a screenshot, a copied picture) joins the list. */
  @HostListener('document:paste', ['$event'])
  paste(event: ClipboardEvent): void {
    const files = Array.from(event.clipboardData?.files ?? []);
    if (files.length) {
      event.preventDefault();
      this.add(files);
    }
  }


  remove(entry: Entry): void {
    this.entries = this.entries.filter(e => e !== entry);
  }


  addTag(target: TagTarget): void {
    this.tags = [...this.tags, { entityType: target.entityType, entityId: target.entityId }];
  }


  removeTag(key: string): void {
    this.tags = this.tags.filter(t => tagKey(t.entityType, t.entityId) !== key);
  }


  /** One file after the other; closes when every one went in, otherwise shows what failed. */
  async upload(): Promise<void> {
    if (this.busy) {
      return;
    }
    this.busy = true;
    for (const entry of this.entries.filter(e => e.status === 'waiting')) {
      entry.status = 'uploading';
      this.cdr.markForCheck();
      let stored = false;
      let existing = false;
      try {
        const duplicate = await this.images.findDuplicate(entry.file);
        existing = !!duplicate;
        const imageId = duplicate
          ? duplicate.id
          : (await this.images.upload(entry.file, this.kind, { keepSize: this.kind === 'combat_map' })).id;
        stored = true;
        await this.images.tagImages([imageId], this.tags);
        entry.status = existing ? 'existing' : 'done';
      } catch (error) {
        entry.status = 'error';
        if (!stored) {
          entry.message = error instanceof Error && error.message ? error.message : 'Hochladen fehlgeschlagen.';
        } else if (existing) {
          entry.message = 'Schon vorhanden, aber nicht markiert: es gehört jemand anderem.';
        } else {
          entry.message = 'Hochgeladen, aber nicht markiert.';
        }
      }
      this.cdr.markForCheck();
    }
    this.busy = false;
    if (this.entries.length && this.entries.every(e => e.status === 'done' || e.status === 'existing')) {
      this.dismissPopover.emit(true);
    }
    this.cdr.markForCheck();
  }


  private add(files: File[]): void {
    for (const file of files) {
      const raster = RASTER.includes(file.type);
      this.entries.push({
        file,
        status: raster ? 'waiting' : 'error',
        message: raster ? undefined : 'Nur PNG, JPEG, GIF oder WebP.',
      });
    }
    this.cdr.markForCheck();
  }
}
