import type { TaggedImage } from '../../core/models/image';

export interface EditSceneProps {
  /** Set when editing; omitted when creating */
  image?: TaggedImage;
  /** Preselected person when creating from a person page */
  personId?: string;
}
