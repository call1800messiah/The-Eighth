import type { ParamMap, Params } from '@angular/router';

import type { ImageEntityType, ImageKind } from '../../core/models/image';

export const IMAGE_KINDS: readonly ImageKind[] = ['scene', 'portrait', 'banner', 'location', 'combat_map', 'icon', 'other'];
const ENTITY_TYPES: readonly ImageEntityType[] = ['person', 'place', 'quest', 'note', 'enemy', 'achievement', 'historic_event'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const KIND_LABELS: Record<ImageKind, string> = {
  scene: 'Szenen',
  portrait: 'Porträts',
  banner: 'Banner',
  location: 'Orte',
  combat_map: 'Kampfkarten',
  icon: 'Symbole',
  other: 'Sonstige',
};

export interface TagRef {
  type: ImageEntityType;
  id: string;
}

/** Who sees an image: anyone it is shared with, or no one (GM filter). */
export type Visibility = 'all' | 'shared' | 'hidden';
export type GallerySort = 'uploaded' | 'in_game';

export interface GalleryFilter {
  kinds: ImageKind[];
  /** All of them (AND). */
  tags: TagRef[];
  /** A place or quest tag also matches its sub-places and sub-quests. */
  children: boolean;
  untagged: boolean;
  visibility: Visibility;
  sort: GallerySort;
}

export const DEFAULT_FILTER: GalleryFilter = {
  kinds: [],
  tags: [],
  children: true,
  untagged: false,
  visibility: 'all',
  sort: 'uploaded',
};


/**
 * Reads a filter from the URL. Unknown or malformed values are dropped, so a
 * mangled link still opens the gallery: `?kind=scene,portrait&tag=person:<id>,
 * place:<id>&sub=0&untagged=1&visible=hidden&sort=ingame`.
 */
export function parseGalleryFilter(params: ParamMap): GalleryFilter {
  const list = (key: string) => (params.get(key) ?? '').split(',').map(v => v.trim()).filter(Boolean);
  const kinds = list('kind').filter((k): k is ImageKind => IMAGE_KINDS.includes(k as ImageKind));
  const tags: TagRef[] = [];
  for (const entry of list('tag')) {
    const [type, id] = entry.split(':');
    if (ENTITY_TYPES.includes(type as ImageEntityType) && UUID.test(id ?? '')
      && !tags.some(t => t.type === type && t.id === id)) {
      tags.push({ type: type as ImageEntityType, id: id.toLowerCase() });
    }
  }
  const visible = params.get('visible');
  return {
    kinds: [...new Set(kinds)],
    tags,
    children: params.get('sub') !== '0',
    untagged: params.get('untagged') === '1',
    visibility: visible === 'shared' || visible === 'hidden' ? visible : 'all',
    sort: params.get('sort') === 'ingame' ? 'in_game' : 'uploaded',
  };
}


/** The URL query of a filter; defaults are left out so a plain gallery has a plain URL. */
export function galleryQueryParams(filter: GalleryFilter): Params {
  const params: Params = {};
  if (filter.kinds.length) params['kind'] = filter.kinds.join(',');
  if (filter.tags.length) params['tag'] = filter.tags.map(t => `${t.type}:${t.id}`).join(',');
  if (!filter.children) params['sub'] = '0';
  if (filter.untagged) params['untagged'] = '1';
  if (filter.visibility !== 'all') params['visible'] = filter.visibility;
  if (filter.sort === 'in_game') params['sort'] = 'ingame';
  return params;
}


/** The arguments of search_images() for a filter. */
export function searchArgs(filter: GalleryFilter, offset: number, limit: number) {
  return {
    p_kinds: filter.kinds.length ? filter.kinds : null,
    p_tags: filter.tags.map(t => ({ type: t.type, id: t.id, children: filter.children })),
    p_untagged: filter.untagged,
    p_shared: filter.visibility === 'all' ? null : filter.visibility === 'shared',
    p_sort: filter.sort,
    p_limit: limit,
    p_offset: offset,
  };
}
