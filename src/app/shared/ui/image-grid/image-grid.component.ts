import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

import { IconComponent } from '../../icon/icon.component';
import { ImageFallbackDirective } from '../../directives/image-fallback.directive';
import { imageLabel } from '../../utils/image-label';
import type { GalleryImage } from '../../../core/models/gallery-image';

/** Base row height of the justified grid, in px. */
const ROW = 200;
/** Ratio used when the image's size is unknown. */
const FALLBACK_RATIO = 1.5;

/**
 * A justified grid: every row fills the width at one shared height, so no
 * image is cropped. Tiles open an image, or toggle it while selecting.
 * docs/design/components/ImageGrid.
 */
@Component({
  selector: 'ui-image-grid',
  imports: [IconComponent, ImageFallbackDirective],
  templateUrl: './image-grid.component.html',
  styleUrl: './image-grid.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiImageGridComponent {
  readonly images = input.required<GalleryImage[]>();
  readonly selectable = input(false);
  readonly selected = input<ReadonlySet<string>>(new Set());
  /** Images that cannot be selected are disabled while selecting. */
  readonly canSelect = input<(image: GalleryImage) => boolean>(() => true);
  /** GM: mark images not shared with anyone. */
  readonly showHidden = input(false);
  /** The role pill (Porträt, Banner, Titelbild) of an image, if any. */
  readonly roleOf = input<(image: GalleryImage) => string | null>(() => null);
  readonly open = output<GalleryImage>();
  readonly toggle = output<GalleryImage>();

  protected readonly label = imageLabel;

  flex(image: GalleryImage): string {
    const ratio = image.width && image.height ? image.width / image.height : FALLBACK_RATIO;
    const r = Math.round(ratio * 1000) / 1000;
    return `${r} 1 ${r * ROW}px`;
  }

  click(image: GalleryImage): void {
    if (this.selectable()) {
      this.toggle.emit(image);
    } else {
      this.open.emit(image);
    }
  }
}
