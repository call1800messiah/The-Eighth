export type ImageKind = 'scene' | 'portrait' | 'banner' | 'location' | 'combat_map' | 'icon' | 'other';

export const IMAGE_KINDS: readonly ImageKind[] = ['scene', 'portrait', 'banner', 'location', 'combat_map', 'icon', 'other'];

export const KIND_LABELS: Record<ImageKind, string> = {
  scene: 'Szenen',
  portrait: 'Porträts',
  banner: 'Banner',
  location: 'Orte',
  combat_map: 'Kampfkarten',
  icon: 'Symbole',
  other: 'Sonstige',
};

/** The kind as one image of it is called. */
export const KIND_LABEL_SINGULAR: Record<ImageKind, string> = {
  scene: 'Szene',
  portrait: 'Porträt',
  banner: 'Banner',
  location: 'Ort',
  combat_map: 'Kampfkarte',
  icon: 'Symbol',
  other: 'Sonstiges',
};
export type ImageRole = 'depicts' | 'portrait' | 'banner' | 'cover' | 'icon' | 'map';
export type ImageEntityType = 'person' | 'place' | 'quest' | 'note' | 'enemy' | 'achievement' | 'historic_event';
/** Roles of which an entity has at most one image. */
export type DisplayRole = 'portrait' | 'banner' | 'cover' | 'icon';

/** The noun for a role ("Porträt"); a plain tag (`depicts`) has none. */
export const ROLE_LABELS: Record<ImageRole, string> = {
  depicts: '',
  portrait: 'Porträt',
  banner: 'Banner',
  cover: 'Titelbild',
  icon: 'Symbol',
  map: 'Karte',
};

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
