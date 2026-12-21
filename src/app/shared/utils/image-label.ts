import type { GalleryImage } from '../../core/models/gallery-image';
import { KIND_LABEL_SINGULAR } from '../../core/models/image';
import { markdownToPlainText } from '../markdown/mentions';

/** How an image is named in titles and labels: alt text, caption, or its kind. */
export function imageLabel(image: Pick<GalleryImage, 'altText' | 'caption' | 'kind'>): string {
  return image.altText || markdownToPlainText(image.caption) || KIND_LABEL_SINGULAR[image.kind];
}
