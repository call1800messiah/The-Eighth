import { Component, ChangeDetectionStrategy, ChangeDetectorRef, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { faTimes } from '@fortawesome/free-solid-svg-icons';

import { CombatMapService, MAP_IMAGE_TYPES } from '../../services/combat-map.service';
import { GalleryService, GALLERY_PAGE } from '../../../core/services/gallery.service';
import { TagTarget, TagTargetService } from '../../../core/services/tag-target.service';
import { DEFAULT_FILTER, GalleryFilter } from '../../../core/models/gallery-filter';
import type { GalleryImage } from '../../../core/models/gallery-image';
import { KIND_LABEL_SINGULAR } from '../../../core/models/image';
import { markdownToPlainText } from '../../../shared/markdown/mentions';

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
  standalone: false,
})
export class CombatMapPickerComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);
  private gallery = inject(GalleryService);
  private maps = inject(CombatMapService);
  private tagTargets = inject(TagTargetService);

  @Input() props: CombatMapPickerProps = { currentImageId: null };
  @Output() dismissPopover = new EventEmitter<boolean>();

  acceptedTypes = MAP_IMAGE_TYPES.join(',');
  faTimes = faTimes;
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
  private generation = 0;


  async ngOnInit(): Promise<void> {
    this.placeId = await this.maps.getPlaceId();
    await this.load();
  }


  async choosePlace(target: TagTarget | null): Promise<void> {
    const placeId = target?.entityId ?? null;
    this.message = '';
    if (!await this.maps.setPlace(placeId)) {
      this.message = 'Der Ort konnte nicht gespeichert werden.';
      this.cdr.markForCheck();
      return;
    }
    this.placeId = placeId;
    await this.load();
  }


  async loadMore(): Promise<void> {
    if (this.loading || this.exhausted) {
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
        this.message = 'Die Karten konnten nicht geladen werden.';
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
    await this.whileBusy(async () => {
      const result = await this.maps.uploadImage(file, this.placeId);
      if (result === 'ok') {
        this.dismissPopover.emit(true);
      } else if (result === 'untagged') {
        this.message = 'Die Karte ist gesetzt, konnte aber nicht dem Ort zugeordnet werden.';
      } else {
        this.message = 'Die Karte konnte nicht hochgeladen werden.';
      }
    });
  }


  placeName(targets: Map<string, TagTarget> | null): string {
    return targets?.get(`place:${this.placeId}`)?.name ?? 'Unbekannter Ort';
  }


  label(image: GalleryImage): string {
    return image.altText || markdownToPlainText(image.caption) || KIND_LABEL_SINGULAR[image.kind];
  }


  /** The place's maps (one request), then the first page of all others. */
  private async load(): Promise<void> {
    const generation = ++this.generation;
    this.placeMaps = [];
    this.otherMaps = [];
    this.offset = 0;
    this.exhausted = false;
    this.loading = true;
    this.cdr.markForCheck();
    try {
      const placeMaps = this.placeId
        ? await this.gallery.search(this.filter([{ type: 'place', id: this.placeId }]), 0, PLACE_MAPS_LIMIT)
        : [];
      if (generation !== this.generation) {
        return;
      }
      this.placeMaps = placeMaps;
      const found = await this.gallery.search(this.filter([]), 0);
      if (generation !== this.generation) {
        return;
      }
      this.addOthers(found);
    } catch {
      if (generation === this.generation) {
        this.message = 'Die Karten konnten nicht geladen werden.';
      }
    } finally {
      if (generation === this.generation) {
        this.loading = false;
      }
      this.cdr.markForCheck();
    }
  }


  private addOthers(found: GalleryImage[]): void {
    this.offset += found.length;
    this.exhausted = found.length < GALLERY_PAGE;
    const shown = new Set([...this.placeMaps, ...this.otherMaps].map(image => image.id));
    this.otherMaps = [...this.otherMaps, ...found.filter(image => !shown.has(image.id))];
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
