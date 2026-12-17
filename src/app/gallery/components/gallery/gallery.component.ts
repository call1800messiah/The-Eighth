import { Component, ChangeDetectionStrategy, ChangeDetectorRef, DestroyRef, OnInit, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { faEyeSlash } from '@fortawesome/free-solid-svg-icons';

import type { GalleryImage } from '../../models/gallery-image';
import { DEFAULT_FILTER, GalleryFilter, galleryQueryParams, KIND_LABELS, parseGalleryFilter } from '../../models/gallery-filter';
import { GALLERY_PAGE, GalleryService } from '../../services/gallery.service';
import { AuthService } from '../../../core/services/auth.service';
import { TagTarget, TagTargetService } from '../../../core/services/tag-target.service';
import { markdownToPlainText } from '../../../shared/markdown/mentions';

/** Height a row of thumbnails aims at, in pixels; rows stretch to the full width. */
const ROW_HEIGHT = 200;

/**
 * Every image the viewer may see, filtered by the URL (so a filtered gallery
 * can be linked), loaded a page at a time as the end of the grid scrolls in.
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
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private tagTargets = inject(TagTargetService);

  faEyeSlash = faEyeSlash;
  kindLabels = KIND_LABELS;
  filter: GalleryFilter = DEFAULT_FILTER;
  images: GalleryImage[] = [];
  /** The last search returned less than asked for. */
  exhausted = false;
  loading = false;
  error = false;
  /** Index of the image open in the lightbox. */
  openIndex: number | null = null;
  targets$: Observable<Map<string, TagTarget>> = this.tagTargets.getTargetMap();
  /** Answers to an older search are dropped. */
  private generation = 0;


  get isGM(): boolean {
    return !!this.auth.user?.isGM;
  }


  ngOnInit(): void {
    this.route.queryParamMap.pipe(
      map(parseGalleryFilter),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(filter => {
      this.filter = filter;
      this.openIndex = null;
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
  }


  open(index: number): void {
    this.openIndex = index;
  }


  close(): void {
    this.openIndex = null;
  }


  /** Grows with the aspect ratio, so every row is filled at about the same height. */
  flex(image: GalleryImage): string {
    const ratio = this.ratio(image);
    return `${ratio} 1 ${Math.round(ratio * ROW_HEIGHT)}px`;
  }


  ratio(image: GalleryImage): number {
    return image.width && image.height ? image.width / image.height : 1;
  }


  label(image: GalleryImage): string {
    return image.altText || markdownToPlainText(image.caption) || this.kindLabels[image.kind];
  }


  private async reload(limit: number): Promise<void> {
    const generation = ++this.generation;
    this.loading = true;
    this.error = false;
    try {
      const images = await this.gallery.search(this.filter, 0, limit);
      if (generation !== this.generation) {
        return;
      }
      this.images = images;
      this.exhausted = images.length < limit;
      if (this.openIndex !== null && this.openIndex >= images.length) {
        this.openIndex = images.length ? images.length - 1 : null;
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
  }
}
