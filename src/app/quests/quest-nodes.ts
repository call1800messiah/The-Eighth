import { markdownToPlainText } from '../shared/markdown/mentions';
import { TreeNode, buildTree } from '../shared/ui/tree/tree-node';
import type { Quest } from './models/quest';
import { QuestsService } from './services/quests.service';

/** How many of a quest's direct sub-quests are done; null without any. */
export function questProgress(quest: Quest): { done: number; total: number } | null {
  const subs = quest.subQuests ?? [];
  return subs.length ? { done: subs.filter(sub => sub.completed).length, total: subs.length } : null;
}

/**
 * The quests as trees. Progress is for GMs only: players may not see every
 * sub-quest, and a number would give the hidden ones away. `access` (the
 * indicator, GM only) defaults to `isGM`; the Übersicht shows it without
 * progress.
 */
export function questNodes(quests: Quest[], isGM: boolean, access = isGM): TreeNode[] {
  return buildTree(quests, (quest, children) => {
    const progress = isGM ? questProgress(quest) : null;
    return {
      id: quest.id,
      name: quest.name,
      link: `/quests/${quest.id}`,
      type: QuestsService.questTypes[quest.type],
      done: quest.completed,
      draft: quest.status === 'draft',
      search: [QuestsService.questTypes[quest.type] ?? '', markdownToPlainText(quest.description)],
      ...(access && quest.status !== 'draft' && { access: quest }),
      ...(progress && { progress, meta: `${progress.done} von ${progress.total}` }),
      children,
    };
  });
}

/** Without the done quests; one with something open beneath it stays, as the path to that. */
export function withoutDone(nodes: TreeNode[]): TreeNode[] {
  return nodes.flatMap(node => {
    const children = withoutDone(node.children);
    return node.done && !children.length ? [] : [{ ...node, children }];
  });
}
