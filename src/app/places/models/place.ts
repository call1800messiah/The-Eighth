import { PlaceType } from './place-type.enum';
import { AccessControlledItem } from '../../core/models/access-controlled-item';

export interface Place extends AccessControlledItem {
  /** 'draft' until a GM publishes what Claude created (migration 013). */
  status?: 'draft' | 'published';
  /** Rendered URL of the image, large size. */
  image: string;
  /** Rendered URL of the image, thumb size, for lists. */
  imageThumb?: string;
  /** Image id of the cover, when one is visible to the viewer. */
  imageId?: string;
  inhabitants?: string;
  name: string;
  parent?: {
    id: string,
    name?: string,
  };
  parts?: Place[];
  type: PlaceType;
}
