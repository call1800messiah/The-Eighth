import { TreeNode, buildTree } from '../shared/ui/tree/tree-node';
import type { Place } from './models/place';
import { PlaceService } from './services/place.service';

/** The places as trees, each with how many places it holds directly and, for GMs, who can see it. */
export function placeNodes(places: Place[], isGM: boolean): TreeNode[] {
  return buildTree(places, (place, children) => ({
    id: place.id,
    name: place.name,
    link: `/places/${place.id}`,
    type: PlaceService.placeTypes[place.type],
    thumbUrl: place.imageThumb,
    icon: 'map-pin',
    draft: place.status === 'draft',
    ...(isGM && place.status !== 'draft' && { access: place }),
    ...(children.length && { meta: children.length === 1 ? '1 Ort' : `${children.length} Orte` }),
    children,
  }));
}
