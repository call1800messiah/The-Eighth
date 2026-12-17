import { Person } from '../../people/models/person';
import { AccessControlledItem } from '../../core/models/access-controlled-item';

export interface Achievement extends AccessControlledItem {
  description: string;
  /** Render URL of the uploaded image, or null for the default trophy. */
  icon: string | null;
  /** Image id of the icon, when one is visible to the viewer. */
  iconId?: string;
  id: string;
  name: string;
  people: Person[];
  unlocked: Date;
}
