import { Component, ChangeDetectionStrategy, ChangeDetectorRef, DestroyRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';

import type { GalleryImage } from '../../../core/models/gallery-image';
import type { ImageEntityType } from '../../../core/models/image';
import { DEFAULT_FILTER, GalleryFilter, galleryQueryParams, parseGalleryFilter } from '../../../core/models/gallery-filter';
import { GALLERY_PAGE, GalleryService } from '../../../core/services/gallery.service';
import { AuthService } from '../../../core/services/auth.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { ImageService } from '../../../core/services/image.service';
import { PopoverService } from '../../../core/services/popover.service';
import { TAG_TYPE_LABELS, TagTarget, TagTargetService, tagKey } from '../../../core/services/tag-target.service';
import { UploadImagesComponent, UploadImagesProps } from '../../../shared/components/upload-images/upload-images.component';

/**
 * Every image the viewer may see, filtered by the URL (so a filtered gallery
 * can be linked), loaded a page at a time as the end of the grid scrolls in.
 * Images are uploaded with a button, by dropping or by pasting them, and
 * tagged in bulk after selecting them.
 */
@Component({
  selector: 'app-gallery',
  templateUrl: './gallery.component.html',
  styleUrls: ['./gallery.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false,
})
export class GalleryComponent implements OnInit {
  private auth = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);
  private destroyRef = inject(DestroyRef);
  private gallery = inject(GalleryService);
  private imageService = inject(ImageService);
  private popover = inject(PopoverService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private tagTargets = inject(TagTargetService);

  typeLabels = TAG_TYPE_LABELS;
  filter: GalleryFilter = DEFAULT_FILTER;
  images: GalleryImage[] = [];
  /** The last search returned less than asked for. */
  exhausted = false;
  loading = false;
  error = false;
  /**
   * The image open in the lightbox, by id: a reload can move it in the list
   * (a new upload, a changed date), and the lightbox must stay on it.
   */
  private openImageId: string | null = null;
  /** Clicking a tile selects it instead of opening it. */
  selecting = false;
  /** Replaced on every change, never changed in place: the grid compares it by reference. */
  readonly selected = signal<ReadonlySet<string>>(new Set());
  readonly selectedIds = computed(() => [...this.selected()]);
  /** Who uploaded each selected image: an owner sees their image without a row. */
  readonly selectedOwners = signal<Record<string, string>>({});
  /** "Zugriff regeln" for the selection is open. */
  sharing = false;
  bulkBusy = false;
  bulkError: string | null = null;
  targets$: Observable<Map<string, TagTarget>> = this.tagTargets.getTargetMap();
  /** Answers to an older search are dropped. */
  private generation = 0;
  /** An image to open once it is loaded (`?open=<id>`, e.g. from an entity's image strip). */
  private openId: string | null = null;
  private searched = false;
  readonly canSelect = (image: GalleryImage) => this.canEdit(image);

  constructor() {
    inject(NavigationService).setPageLabel('Galerie');
  }


  get isGM(): boolean {
    return !!this.auth.user?.isGM;
  }


  /** Where the open image is in the list, or null when none is open. */
  get openIndex(): number | null {
    if (!this.openImageId) {
      return null;
    }
    const index = this.images.findIndex(i => i.id === this.openImageId);
    return index >= 0 ? index : null;
  }


  get openImage(): GalleryImage | null {
    const index = this.openIndex;
    return index === null ? null : this.images[index];
  }


  ngOnInit(): void {
    this.route.queryParamMap.pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(params => {
      const filter = parseGalleryFilter(params);
      this.openId = params.get('open');
      // Only `open` changed (the lightbox closed): no new search
      if (this.searched && JSON.stringify(filter) === JSON.stringify(this.filter)) {
        this.openRequested();
        this.cdr.markForCheck();
        return;
      }
      this.searched = true;
      this.filter = filter;
      this.openImageId = null;
      this.reload(GALLERY_PAGE);
    });

    // Someone uploads, tags or shares: search again, keeping as many as were loaded
    this.gallery.changes().pipe(
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(() => this.reload(Math.max(this.images.length, GALLERY_PAGE)));
  }


  setFilter(filter: GalleryFilter): void {
    this.router.navigate([], { relativeTo: this.route, queryParams: galleryQueryParams(filter), replaceUrl: true });
  }


  async loadMore(): Promise<void> {
    if (this.loading || this.exhausted || this.error) {
      return;
    }
    const generation = this.generation;
    this.loading = true;
    try {
      const page = await this.gallery.search(this.filter, this.images.length);
      if (generation !== this.generation) {
        return;
      }
      const known = new Set(this.images.map(i => i.id));
      this.images = [...this.images, ...page.filter(i => !known.has(i.id))];
      this.exhausted = page.length < GALLERY_PAGE;
    } catch {
      if (generation === this.generation) {
        this.error = true;
      }
    } finally {
      if (generation === this.generation) {
        this.loading = false;
      }
      this.cdr.markForCheck();
    }
    if (generation === this.generation) {
      this.openRequested();
    }
  }


  /** Selects the image, or takes it out of the selection. */
  toggle(image: GalleryImage): void {
    if (!this.canEdit(image)) {
      return;
    }
    const selected = new Set(this.selected());
    if (!selected.delete(image.id)) {
      selected.add(image.id);
    }
    this.select(selected);
  }


  open(image: GalleryImage | undefined): void {
    this.openImageId = image?.id ?? null;
  }


  /** Closes the lightbox, and drops `open` from the URL so a reload does not open it again. */
  close(): void {
    this.openImageId = null;
    if (this.route.snapshot?.queryParamMap.has('open')) {
      this.router.navigate([], { relativeTo: this.route, queryParams: { open: null }, queryParamsHandling: 'merge', replaceUrl: true });
    }
  }


  /** Only the owner and GMs tag an image, so only those can be selected. */
  canEdit(image: GalleryImage): boolean {
    const user = this.auth.user;
    return !!user && (user.isGM || user.id === image.owner);
  }


  toggleSelecting(): void {
    this.selecting = !this.selecting;
    this.select(new Set());
    this.bulkError = null;
  }


  /** The tags (`depicts`) on the selected images, to remove one from all of them. */
  selectedTags(targets: Map<string, TagTarget> | null): TagTarget[] {
    const keys = new Set<string>();
    for (const image of this.images) {
      if (this.selected().has(image.id)) {
        image.links.filter(l => l.role === 'depicts').forEach(l => keys.add(tagKey(l.entityType, l.entityId)));
      }
    }
    return [...keys].map(key => targets?.get(key)).filter((t): t is TagTarget => !!t)
      .sort((a, b) => a.name.localeCompare(b.name));
  }


  async tagSelected(target: TagTarget): Promise<void> {
    await this.bulk(() => this.imageService.tagImages(this.selectedIds(), [{ entityType: target.entityType, entityId: target.entityId }]));
  }


  async untagSelected(key: string): Promise<void> {
    if (!key) {
      return;
    }
    const [entityType, entityId] = key.split(':') as [ImageEntityType, string];
    await this.bulk(() => this.imageService.untagImages(this.selectedIds(), entityType, entityId));
  }


  /** Opens the upload, pre-set from the filter: its one kind, and its tags on every new image. */
  upload(files: File[] = []): void {
    this.popover.showPopover<UploadImagesProps>('Bilder hochladen', UploadImagesComponent, {
      kind: this.filter.kinds.length === 1 ? this.filter.kinds[0] : 'scene',
      tags: this.filter.tags.map(t => ({ entityType: t.type, entityId: t.id })),
      files,
    });
  }


  @HostListener('document:dragover', ['$event'])
  dragOver(event: DragEvent): void {
    if (!this.popover.isPopoverVisible$.value && event.dataTransfer?.types.includes('Files')) {
      event.preventDefault();
    }
  }


  /** Images dropped onto the page open the upload with them. */
  @HostListener('document:drop', ['$event'])
  drop(event: DragEvent): void {
    const files = Array.from(event.dataTransfer?.files ?? []);
    if (!this.popover.isPopoverVisible$.value && files.length) {
      event.preventDefault();
      this.upload(files);
    }
  }


  /** A pasted image opens the upload with it, unless it is pasted into a field. */
  @HostListener('document:paste', ['$event'])
  paste(event: ClipboardEvent): void {
    const target = event.target as HTMLElement | null;
    const inField = !!target && (['INPUT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable);
    const files = Array.from(event.clipboardData?.files ?? []);
    if (!this.popover.isPopoverVisible$.value && !inField && files.length) {
      event.preventDefault();
      this.upload(files);
    }
  }


  private select(ids: ReadonlySet<string>): void {
    this.selected.set(ids);
    this.selectedOwners.set(Object.fromEntries(
      this.images.filter(image => ids.has(image.id)).map(image => [image.id, image.owner])));
    if (!ids.size) {
      this.sharing = false;
    }
  }


  private async bulk(write: () => Promise<void>): Promise<void> {
    if (!this.selected().size || this.bulkBusy) {
      return;
    }
    this.bulkBusy = true;
    this.bulkError = null;
    try {
      await write();
    } catch {
      this.bulkError = 'Die Markierungen konnten nicht geändert werden.';
    } finally {
      this.bulkBusy = false;
      this.cdr.markForCheck();
    }
  }


  /**
   * Searches again from the start for at least `count` images, a page at a
   * time: the server returns at most 200 at once, and asking for more would
   * end the list there.
   */
  private async reload(count: number): Promise<void> {
    const generation = ++this.generation;
    const openBefore = this.openIndex;
    this.loading = true;
    this.error = false;
    try {
      let images: GalleryImage[] = [];
      let exhausted = false;
      while (images.length < count && !exhausted) {
        const page = await this.gallery.search(this.filter, images.length);
        if (generation !== this.generation) {
          return;
        }
        const known = new Set(images.map(i => i.id));
        images = [...images, ...page.filter(i => !known.has(i.id))];
        exhausted = page.length < GALLERY_PAGE;
      }
      this.images = images;
      this.exhausted = exhausted;
      const ids = new Set(images.map(i => i.id));
      const kept = this.selectedIds().filter(id => ids.has(id));
      if (kept.length !== this.selected().size) {
        this.select(new Set(kept));
      }
      // The open image is gone (deleted, or out of the filter): show its neighbour
      if (this.openImageId && !ids.has(this.openImageId)) {
        this.openImageId = images.length && openBefore !== null
          ? images[Math.min(openBefore, images.length - 1)].id
          : null;
      }
    } catch {
      if (generation === this.generation) {
        this.images = [];
        this.error = true;
      }
    } finally {
      if (generation === this.generation) {
        this.loading = false;
      }
      this.cdr.markForCheck();
    }
    if (generation === this.generation) {
      this.openRequested();
    }
  }


  /**
   * Opens the image `?open=` asks for, once. Until it is loaded, further
   * pages are loaded, as long as there are any.
   */
  private openRequested(): void {
    if (!this.openId) {
      return;
    }
    if (this.images.some(i => i.id === this.openId)) {
      this.openImageId = this.openId;
      this.openId = null;
      this.cdr.markForCheck();
    } else if (!this.exhausted && !this.loading && !this.error) {
      this.loadMore();
    }
  }
}
