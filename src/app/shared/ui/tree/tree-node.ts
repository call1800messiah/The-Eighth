import type { AccessControlledItem } from '../../../core/models/access-controlled-item';
import type { IconName } from '../../icon/icons';
import { FilterQuery, matchesFilterQuery, parseFilterQuery } from '../../utils/filter-query';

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
  /** One of Claude's drafts, still to be reviewed. */
  draft?: boolean;
  /** Shows who can see it and opens the access form; GM only, and not for drafts, which no player sees. */
  access?: AccessControlledItem;
  /** Further text the filter looks at, beside the name. */
  search?: string[];
  children: TreeNode[];
}

/** Alphabetical at every level, German collation. */
export function sortTree(nodes: TreeNode[]): TreeNode[] {
  return [...nodes]
    .sort((a, b) => a.name.localeCompare(b.name, 'de'))
    .map(node => ({ ...node, children: sortTree(node.children) }));
}

const unaccent = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '');

/** The list filters' query language (AND, |, -word, "…"), ignoring accents. */
const parse = (filter: string): FilterQuery => parseFilterQuery(unaccent(filter));

const isHit = (node: TreeNode, query: FilterQuery) =>
  matchesFilterQuery(query, [node.name, ...(node.search ?? [])].map(unaccent));

/**
 * The hits and the path to each. A hit keeps everything beneath it, unless
 * the query excludes something: then only what passes stays.
 */
export function filterTree(nodes: TreeNode[], filter: string): TreeNode[] {
  const query = parse(filter);
  if (!query.length) {
    return nodes;
  }
  const excludes = query.some(group => group.some(term => term.negated));
  const visit = (list: TreeNode[]): TreeNode[] => list.flatMap(node => {
    const hit = isHit(node, query);
    if (hit && !excludes) {
      return [node];
    }
    const children = visit(node.children);
    return hit || children.length ? [{ ...node, children }] : [];
  });
  return visit(nodes);
}

/** Every id in the trees, for "Alle aufklappen". */
export function treeIds(nodes: TreeNode[]): string[] {
  return nodes.flatMap(node => [node.id, ...treeIds(node.children)]);
}

/** The nodes on the way to each hit (not the hits), for opening a filtered tree. */
export function filterPathIds(shown: TreeNode[], filter: string): string[] {
  const query = parse(filter);
  if (!query.length) {
    return [];
  }
  return shown.flatMap(node => isHit(node, query) || !node.children.length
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

/** What a tree is built from: a place or quest that names its parent. */
interface TreeItem {
  id: string;
  parent?: { id: string } | null;
}

/**
 * The items as trees. An item whose parent the viewer cannot see stands at
 * the top level, and every item appears once, even if parents form a circle.
 */
export function buildTree<T extends TreeItem>(items: T[], toNode: (item: T, children: TreeNode[]) => TreeNode): TreeNode[] {
  const ids = new Set(items.map(item => item.id));
  const childrenOf = new Map<string, T[]>();
  const roots: T[] = [];
  for (const item of items) {
    const parentId = item.parent?.id;
    if (parentId && ids.has(parentId)) {
      childrenOf.set(parentId, [...(childrenOf.get(parentId) ?? []), item]);
    } else {
      roots.push(item);
    }
  }
  const placed = new Set<string>();
  const place = (list: T[]): TreeNode[] => list.flatMap(item => {
    if (placed.has(item.id)) {
      return [];
    }
    placed.add(item.id);
    return [toNode(item, place(childrenOf.get(item.id) ?? []))];
  });
  // What is left after the roots is a circle of parents.
  return [...place(roots), ...place(items)];
}

/** The items above one, top first, as far as the viewer can see them. */
export function ancestorsOf<T extends TreeItem>(items: T[], item: T): T[] {
  const byId = new Map(items.map(entry => [entry.id, entry]));
  const path: T[] = [];
  let parent = item.parent && byId.get(item.parent.id);
  while (parent && parent.id !== item.id && !path.includes(parent)) {
    path.unshift(parent);
    parent = parent.parent && byId.get(parent.parent.id);
  }
  return path;
}

/** The ids of an item and everything beneath it: none of them can be its parent. */
export function branchIds<T extends TreeItem>(items: T[], id: string): Set<string> {
  const branch = new Set([id]);
  for (let size = 0; size !== branch.size;) {
    size = branch.size;
    items.filter(item => item.parent && branch.has(item.parent.id)).forEach(item => branch.add(item.id));
  }
  return branch;
}

/** The node with this id, however deep. */
export function findNode(nodes: TreeNode[], id: string): TreeNode | null {
  for (const node of nodes) {
    const found = node.id === id ? node : findNode(node.children, id);
    if (found) {
      return found;
    }
  }
  return null;
}
