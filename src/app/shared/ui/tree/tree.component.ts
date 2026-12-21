import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';

import { IconComponent } from '../../icon/icon.component';
import { TreeNode, filterTree, sortTree, treeIds } from './tree-node';

/**
 * Places and quests, nested to any depth: alphabetical, top-level blocks in
 * two columns on wide screens. docs/design/components/TreeList.
 */
@Component({
  selector: 'ui-tree',
  imports: [IconComponent, NgTemplateOutlet, RouterLink],
  templateUrl: './tree.component.html',
  styleUrl: './tree.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiTreeComponent {
  readonly nodes = input.required<TreeNode[]>();
  readonly currentId = input<string | undefined>(undefined);
  /** GM: a tick per row (done / open). */
  readonly checks = input(false);
  readonly filter = input('');
  readonly toggleDone = output<TreeNode>();

  private readonly opened = signal<ReadonlySet<string> | null>(null);

  protected readonly sorted = computed(() => sortTree(this.nodes()));
  protected readonly shown = computed(() => filterTree(this.sorted(), this.filter()));
  /** With a filter every hit's path is open; otherwise the user's choice, top level by default. */
  private readonly openIds = computed<ReadonlySet<string>>(() => {
    if (this.filter().trim()) {
      return new Set(treeIds(this.shown()));
    }
    return this.opened() ?? new Set(this.sorted().map(node => node.id));
  });

  isOpen(node: TreeNode): boolean {
    return this.openIds().has(node.id);
  }

  toggle(node: TreeNode): void {
    const next = new Set(this.openIds());
    if (next.has(node.id)) {
      next.delete(node.id);
    } else {
      next.add(node.id);
    }
    this.opened.set(next);
  }

  openAll(): void {
    this.opened.set(new Set(treeIds(this.sorted())));
  }

  closeAll(): void {
    this.opened.set(new Set());
  }

  percent(progress: { done: number; total: number }): number {
    return progress.total ? Math.round(progress.done / progress.total * 100) : 0;
  }
}
