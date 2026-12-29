import { Component, ChangeDetectionStrategy, ChangeDetectorRef, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { AsyncPipe, NgTemplateOutlet } from '@angular/common';
import { Observable } from 'rxjs';

import { SharedModule } from '../../../shared/shared.module';
import { CombatMapService, MAP_IMAGE_TYPES } from '../../services/combat-map.service';
import { GalleryService, GALLERY_PAGE } from '../../../core/services/gallery.service';
import { TagTarget, TagTargetService } from '../../../core/services/tag-target.service';
import { DEFAULT_FILTER, GalleryFilter } from '../../../core/models/gallery-filter';
import type { GalleryImage } from '../../../core/models/gallery-image';
import { imageLabel } from '../../../shared/utils/image-label';

export interface CombatMapPickerProps {
  currentImageId: string | null;
}

/** How many maps of the fight's place the picker shows; a place rarely has more. */
const PLACE_MAPS_LIMIT = 200;

/**
 * Picks the running fight's map from the stored combat maps: the maps of the
 * fight's place (and its sub-places) first, then all others. The place field
 * stores the fight's place. A new map uploaded here is tagged with it.
 */
@Component({
  selector: 'app-combat-map-picker',
  templateUrl: './combat-map-picker.component.html',
  styleUrls: ['./combat-map-picker.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [SharedModule, AsyncPipe, NgTemplateOutlet],
})
export class CombatMapPickerComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);
  private gallery = inject(GalleryService);
  private maps = inject(CombatMapService);
  private tagTargets = inject(TagTargetService);

  @Input() props: CombatMapPickerProps = { currentImageId: null };
  @Output() dismissPopover = new EventEmitter<boolean>();

  acceptedTypes = MAP_IMAGE_TYPES.join(',');
  targets$: Observable<Map<string, TagTarget>> = this.tagTargets.getTargetMap();

  placeId: string | null = null;
  placeMaps: GalleryImage[] = [];
  otherMaps: GalleryImage[] = [];
  /** Where the next page of all maps starts (counted before dropping the place's). */
  private offset = 0;
  exhausted = false;
  loading = false;
  busy = false;
  message = '';
  /** The GM clicked "Aufstellung zurücksetzen" and is asked to confirm. */
  confirmingReset = false;
  /** A search failed; no further pages are loaded until the list is read again. */
  failed = false;
  private generation = 0;


  async ngOnInit(): Promise<void> {
    this.placeId = await this.maps.getPlaceId();
    await this.load();
  }


  async choosePlace(target: TagTarget | null): Promise<void> {
    // One place at a time: a second write could land first and leave another place stored
    if (this.busy) {
      return;
    }
    const placeId = target?.entityId ?? null;
    let saved = false;
    await this.whileBusy(async () => {
      saved = await this.maps.setPlace(placeId);
      if (!saved) {
        this.message = 'Der Ort konnte nicht gespeichert werden.';
      }
    });
    if (saved) {
      this.placeId = placeId;
      await this.load();
    }
  }


  async loadMore(): Promise<void> {
    if (this.loading || this.exhausted || this.failed) {
      return;
    }
    const generation = this.generation;
    this.loading = true;
    try {
      const found = await this.gallery.search(this.filter([]), this.offset);
      if (generation !== this.generation) {
        return;
      }
      this.addOthers(found);
    } catch {
      if (generation === this.generation) {
        this.loadFailed();
      }
    } finally {
      if (generation === this.generation) {
        this.loading = false;
      }
      this.cdr.markForCheck();
    }
  }


  async pick(image: GalleryImage): Promise<void> {
    await this.whileBusy(async () => {
      if (await this.maps.useImage(image.id)) {
        this.dismissPopover.emit(true);
      } else {
        this.message = 'Die Karte konnte nicht gesetzt werden.';
      }
    });
  }


  /** Back to the blank area; the figures stay where they are. */
  async removeImage(): Promise<void> {
    await this.whileBusy(async () => {
      if (await this.maps.removeImage()) {
        this.dismissPopover.emit(true);
      } else {
        this.message = 'Das Kartenbild konnte nicht entfernt werden.';
      }
    });
  }


  /** Every figure back to the starting row. */
  async resetTokens(): Promise<void> {
    this.confirmingReset = false;
    await this.whileBusy(async () => {
      if (await this.maps.resetTokens()) {
        this.dismissPopover.emit(true);
      } else {
        this.message = 'Die Aufstellung konnte nicht zurückgesetzt werden.';
      }
    });
  }


  async upload(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) {
      return;
    }
    if (!MAP_IMAGE_TYPES.includes(file.type)) {
      this.message = 'Bitte ein Bild als PNG, JPEG, GIF oder WebP wählen.';
      this.cdr.markForCheck();
      return;
    }
    let uploaded = false;
    await this.whileBusy(async () => {
      const result = await this.maps.uploadImage(file, this.placeId);
      if (result.status === 'ok') {
        this.dismissPopover.emit(true);
      } else if (result.status === 'untagged') {
        this.message = 'Die Karte ist gesetzt, konnte aber nicht dem Ort zugeordnet werden.';
        // It is the fight's map now: mark it, and list it among the maps
        this.props = { ...this.props, currentImageId: result.imageId };
        uploaded = true;
      } else {
        this.message = 'Die Karte konnte nicht hochgeladen werden.';
      }
    });
    if (uploaded) {
      await this.load();
    }
  }


  placeName(targets: Map<string, TagTarget> | null): string {
    return targets?.get(`place:${this.placeId}`)?.name ?? 'Unbekannter Ort';
  }


  label(image: GalleryImage): string {
    return imageLabel(image);
  }


  /** The place's maps (one request) and the first page of all others, both at once. */
  private async load(): Promise<void> {
    const generation = ++this.generation;
    this.placeMaps = [];
    this.otherMaps = [];
    this.offset = 0;
    this.exhausted = false;
    this.failed = false;
    this.loading = true;
    this.cdr.markForCheck();
    try {
      const [placeMaps, found] = await Promise.all([
        this.placeId
          ? this.gallery.search(this.filter([{ type: 'place', id: this.placeId }]), 0, PLACE_MAPS_LIMIT)
          : Promise.resolve([]),
        this.gallery.search(this.filter([]), 0),
      ]);
      if (generation !== this.generation) {
        return;
      }
      this.placeMaps = placeMaps.filter(hasSize);
      this.addOthers(found);
    } catch {
      if (generation === this.generation) {
        this.loadFailed();
      }
    } finally {
      if (generation === this.generation) {
        this.loading = false;
      }
      this.cdr.markForCheck();
    }
  }


  private loadFailed(): void {
    this.failed = true;
    this.message = 'Die Karten konnten nicht geladen werden.';
  }


  private addOthers(found: GalleryImage[]): void {
    this.offset += found.length;
    this.exhausted = found.length < GALLERY_PAGE;
    const shown = new Set([...this.placeMaps, ...this.otherMaps].map(image => image.id));
    this.otherMaps = [...this.otherMaps, ...found.filter(image => hasSize(image) && !shown.has(image.id))];
  }


  private filter(tags: GalleryFilter['tags']): GalleryFilter {
    return { ...DEFAULT_FILTER, kinds: ['combat_map'], tags, children: true };
  }


  private async whileBusy(work: () => Promise<void>): Promise<void> {
    this.busy = true;
    this.message = '';
    this.cdr.markForCheck();
    try {
      await work();
    } finally {
      this.busy = false;
      this.cdr.markForCheck();
    }
  }
}


/** A map without a stored size would show as the blank area; the size backfill after 034 fills it. */
function hasSize(image: GalleryImage): boolean {
  return (image.width ?? 0) > 0 && (image.height ?? 0) > 0;
}
