import type { ICropperSettings } from 'ngx-img-cropper';
import type { DisplayRole, ImageEntityType, ImageKind } from '../../core/models/image';

export interface EditImageProps {
  /** The entity whose display image this sets, the role it has there, and the kind a new image gets. */
  target: {
    entityType: ImageEntityType;
    entityId: string;
    role: DisplayRole;
    kind: ImageKind;
  };
  cropperSettings?: ICropperSettings;
  /** Rendered URL of the current display image, if any. */
  imageUrl?: string;
  /** Id of the current display image, if any. */
  imageId?: string;
}
