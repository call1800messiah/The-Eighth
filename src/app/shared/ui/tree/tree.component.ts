import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';

import { IconComponent } from '../../icon/icon.component';
import { UiAccessComponent } from '../access/access.component';
import { TreeNode, ancestorIds, filterPathIds, filterTree, sortTree, treeIds } from './tree-node';

/**
 * Places and quests, nested to any depth: alphabetical, top-level blocks in
 * two columns on wide screens. docs/design/components/TreeList.
 */
@Component({
  selector: 'ui-tree',
  imports: [IconComponent, NgTemplateOutlet, RouterLink, UiAccessComponent],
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
  /** 1 in a side column; by default two on wide screens. */
  readonly columns = input<1 | 2>(2);
  readonly toggleDone = output<TreeNode>();

  protected readonly sorted = computed(() => sortTree(this.nodes()));
  protected readonly nested = computed(() => this.sorted().some(node => node.children.length));
  protected readonly shown = computed(() => filterTree(this.sorted(), this.filter()));
  private readonly filtering = computed(() => !!this.filter().trim());

  /** The user's choice without a filter; by default the top level and the path to the current entry. */
  private readonly opened = signal<ReadonlySet<string> | null>(null);
  private readonly defaultOpen = computed<ReadonlySet<string>>(() => new Set([
    ...this.sorted().map(node => node.id),
    ...(this.currentId() ? ancestorIds(this.sorted(), this.currentId()!) : []),
  ]));
  /** While filtering: the path to each hit, set again whenever the filter changes; the user's choice stays untouched. */
  private readonly filterOpen = linkedSignal<ReadonlySet<string>>(
    () => new Set(filterPathIds(this.shown(), this.filter())),
  );
  private readonly openIds = computed<ReadonlySet<string>>(() =>
    this.filtering() ? this.filterOpen() : (this.opened() ?? this.defaultOpen()));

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
    this.setOpen(next);
  }

  openAll(): void {
    this.setOpen(new Set(treeIds(this.filtering() ? this.shown() : this.sorted())));
  }

  closeAll(): void {
    this.setOpen(new Set());
  }

  private setOpen(ids: ReadonlySet<string>): void {
    if (this.filtering()) {
      this.filterOpen.set(ids);
    } else {
      this.opened.set(ids);
    }
  }

  percent(progress: { done: number; total: number }): number {
    return progress.total ? Math.round(progress.done / progress.total * 100) : 0;
  }
}
