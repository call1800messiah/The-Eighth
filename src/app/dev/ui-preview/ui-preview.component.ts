import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, inject, signal, viewChild } from '@angular/core';
import { DomSanitizer } from '@angular/platform-browser';

import { AuthService } from '../../core/services/auth.service';
import { renderMarkdown } from '../../shared/markdown/markdown-renderer';
import { AccessStateService } from '../../shared/services/access-state.service';
import { EntityImagesService } from '../../shared/services/entity-images.service';
import { UiAccessComponent } from '../../shared/ui/access/access.component';
import { UiAvatarComponent } from '../../shared/ui/avatar/avatar.component';
import { UiImageGridComponent } from '../../shared/ui/image-grid/image-grid.component';
import { UiImageWidgetComponent } from '../../shared/ui/image-widget/image-widget.component';
import { UiPageHeaderComponent } from '../../shared/ui/page-header/page-header.component';
import { UiTimelineComponent } from '../../shared/ui/timeline/timeline.component';
import { UiTreeComponent } from '../../shared/ui/tree/tree.component';
import type { GalleryImage } from '../../core/models/gallery-image';
import {
  SAMPLE_ACCESS, SAMPLE_BANNER, SAMPLE_IMAGES, SAMPLE_PLACES, SAMPLE_PORTRAIT, SAMPLE_PROVIDER_VALUES, SAMPLE_QUESTS,
  SAMPLE_TIMELINE,
} from './ui-preview.samples';

const SPOTIFY_ID = '4cOdK2wGLETKBW3PvgPWqT';

/**
 * Dev-only page (/dev/ui) showing every te-* control, type style and ui-*
 * component, to compare with docs/design/components/<Name>/preview.html.
 */
@Component({
  selector: 'app-ui-preview',
  imports: [
    UiAccessComponent, UiAvatarComponent, UiImageGridComponent, UiImageWidgetComponent, UiPageHeaderComponent,
    UiTimelineComponent, UiTreeComponent,
  ],
  providers: [
    { provide: AccessStateService, useValue: SAMPLE_PROVIDER_VALUES.accessState },
    { provide: EntityImagesService, useValue: SAMPLE_PROVIDER_VALUES.entityImages },
    { provide: AuthService, useValue: SAMPLE_PROVIDER_VALUES.auth },
  ],
  templateUrl: './ui-preview.component.html',
  styleUrl: './ui-preview.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiPreviewComponent implements AfterViewInit, OnDestroy {
  private readonly partial = viewChild.required<ElementRef<HTMLInputElement>>('partial');
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly images = SAMPLE_IMAGES;
  protected readonly places = SAMPLE_PLACES;
  protected readonly quests = SAMPLE_QUESTS;
  protected readonly timeline = SAMPLE_TIMELINE;
  protected readonly access = SAMPLE_ACCESS;
  protected readonly portrait = SAMPLE_PORTRAIT;
  protected readonly banner = SAMPLE_BANNER;

  protected readonly textSize = signal<16 | 18>(18);
  protected readonly treeFilter = signal('');
  protected readonly selecting = signal(false);
  protected readonly selected = signal<ReadonlySet<string>>(new Set(['3']));
  protected readonly roleOf = (image: GalleryImage) => image.kind === 'portrait' ? 'Porträt' : null;

  // The renderer's own output, so the chips look as in any text.
  protected readonly spotifyChips = this.sanitizer.bypassSecurityTrustHtml(renderMarkdown(
    `[Sturm über Nequaria – Hans Zimmer](https://open.spotify.com/track/${SPOTIFY_ID}) `
    + `[Seefahrt](https://open.spotify.com/album/${SPOTIFY_ID}) `
    + `[Abend am Hafen – Gordon](https://open.spotify.com/playlist/${SPOTIFY_ID})`,
    undefined, { spotify: true },
  ));
  protected readonly spotifyLabels = this.sanitizer.bypassSecurityTrustHtml(renderMarkdown(
    `[Sturm über Nequaria – Hans Zimmer](https://open.spotify.com/track/${SPOTIFY_ID})`,
  ));

  ngAfterViewInit(): void {
    this.partial().nativeElement.indeterminate = true;
  }

  ngOnDestroy(): void {
    document.documentElement.style.fontSize = '';
  }

  /** The user's text size (16 or 18 px), for checking both. */
  setTextSize(size: 16 | 18): void {
    this.textSize.set(size);
    document.documentElement.style.fontSize = size === 18 ? '' : `${size}px`;
  }

  toggleSelected(image: GalleryImage): void {
    const next = new Set(this.selected());
    if (next.has(image.id)) {
      next.delete(image.id);
    } else {
      next.add(image.id);
    }
    this.selected.set(next);
  }
}
