export type ImageKind = 'scene' | 'portrait' | 'banner' | 'location' | 'combat_map' | 'icon' | 'other';
export type ImageRole = 'depicts' | 'portrait' | 'banner' | 'cover' | 'icon' | 'map';
export type ImageEntityType = 'person' | 'place' | 'quest' | 'note' | 'enemy' | 'achievement' | 'historic_event';
/** Roles of which an entity has at most one image. */
export type DisplayRole = 'portrait' | 'banner' | 'cover' | 'icon';

export interface ImageRecord {
  id: string;
  storagePath: string;
  width: number | null;
  height: number | null;
  kind: ImageKind;
  caption: string;
  owner: string;
  url: string;
  thumbUrl: string;
}

/** An image with the ids of the people tagged in it (`depicts`). */
export type TaggedImage = ImageRecord & { people: string[] };

export interface ImageLink {
  imageId: string;
  entityType: ImageEntityType;
  entityId: string;
  role: ImageRole;
}

/** Where an image is used: a link, or a fight that shows it as its map. */
export interface ImageUsage {
  entityType: ImageEntityType | 'combat_session';
  entityId: string;
  role: ImageRole;
}

export interface DisplayImage {
  imageId: string;
  path: string;
  width: number | null;
  height: number | null;
}

export type DisplayImages = Partial<Record<DisplayRole, DisplayImage>>;
