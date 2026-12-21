import type { IconName } from '../../icon/icons';

/** One entry of a TreeList: a place or a quest with its children. */
export interface TreeNode {
  id: string;
  name: string;
  link: string;
  /** Type label shown after the name ("Stadt", "Nebenquest"). */
  type?: string;
  /** Thumbnail (places); without one, `icon` is shown in its frame. */
  thumbUrl?: string | null;
  icon?: IconName;
  /** What lies beneath ("5 Orte", "3 von 4"); pass only what the viewer may know. */
  meta?: string;
  /** Quest progress over the direct sub-quests; GM only. */
  progress?: { done: number; total: number };
  /** A finished quest: faded, nothing else changes. */
  done?: boolean;
  children: TreeNode[];
}

/** Alphabetical at every level, German collation. */
export function sortTree(nodes: TreeNode[]): TreeNode[] {
  return [...nodes]
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    .map(node => ({ ...node, children: sortTree(node.children) }));
}

const fold = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

/** The hits and the path to each; a hit keeps everything beneath it. */
export function filterTree(nodes: TreeNode[], filter: string): TreeNode[] {
  const query = fold(filter.trim());
  if (!query) {
    return nodes;
  }
  const visit = (list: TreeNode[]): TreeNode[] => list.flatMap(node => {
    if (fold(node.name).includes(query)) {
      return [node];
    }
    const children = visit(node.children);
    return children.length ? [{ ...node, children }] : [];
  });
  return visit(nodes);
}

/** Every id in the trees, for "Alle aufklappen". */
export function treeIds(nodes: TreeNode[]): string[] {
  return nodes.flatMap(node => [node.id, ...treeIds(node.children)]);
}

/** The nodes on the way to each hit (not the hits), for opening a filtered tree. */
export function filterPathIds(shown: TreeNode[], filter: string): string[] {
  const query = fold(filter.trim());
  if (!query) {
    return [];
  }
  return shown.flatMap(node => fold(node.name).includes(query) || !node.children.length
    ? []
    : [node.id, ...filterPathIds(node.children, filter)]);
}

/** The ids above a node, top first; empty when it is not in the trees. */
export function ancestorIds(nodes: TreeNode[], id: string, path: string[] = []): string[] {
  for (const node of nodes) {
    if (node.id === id) {
      return path;
    }
    const found = ancestorIds(node.children, id, [...path, node.id]);
    if (found.length) {
      return found;
    }
  }
  return [];
}
