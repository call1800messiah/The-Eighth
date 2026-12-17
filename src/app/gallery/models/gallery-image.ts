import type { InGameDate } from '@the-eighth/fantasy-calendar';

import type { ImageKind, ImageLink } from '../../core/models/image';

/** An image as the gallery shows it, with the links the viewer may see. */
export interface GalleryImage {
  id: string;
  storagePath: string;
  width: number | null;
  height: number | null;
  kind: ImageKind;
  caption: string;
  altText: string;
  credit: string;
  date: InGameDate | null;
  owner: string;
  createdAt: Date;
  /** Shared with someone; only meaningful to a GM, who sees every access row. */
  shared: boolean;
  links: ImageLink[];
  url: string;
  thumbUrl: string;
  largeUrl: string;
}
