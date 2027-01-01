import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';

import { ImageFallbackDirective } from '../../directives/image-fallback.directive';
import { IconComponent } from '../../icon/icon.component';
import { UiAccessComponent } from '../access/access.component';
import { TreeNode, ancestorIds, filterPathIds, filterTree, sortTree, treeIds } from './tree-node';

/**
 * Places and quests, nested to any depth: alphabetical, top-level blocks in
 * two columns on wide screens. docs/design/components/TreeList.
 */
@Component({
  selector: 'ui-tree',
  imports: [IconComponent, ImageFallbackDirective, NgTemplateOutlet, RouterLink, UiAccessComponent],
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
  /** Everything open to begin with, instead of the top level only, and no buttons to open or close all. */
  readonly expanded = input(false);
  /** The type at the end of each row, right-aligned, instead of after the name. */
  readonly typeEnd = input(false);
  readonly toggleDone = output<TreeNode>();

  protected readonly sorted = computed(() => sortTree(this.nodes()));
  protected readonly nested = computed(() => this.sorted().some(node => node.children.length));
  protected readonly shown = computed(() => filterTree(this.sorted(), this.filter()));
  private readonly filtering = computed(() => !!this.filter().trim());

  /** The user's choice without a filter; by default the top level and the path to the current entry. */
  private readonly opened = signal<ReadonlySet<string> | null>(null);
  private readonly defaultOpen = computed<ReadonlySet<string>>(() => new Set([
    ...(this.expanded() ? treeIds(this.sorted()) : this.sorted().map(node => node.id)),
    ...(this.currentId() ? ancestorIds(this.sorted(), this.currentId()!) : []),
  ]));
  /** While filtering: what the user opened or closed since the filter changed; it outlasts new data. */
  private readonly filterToggles = linkedSignal<string, ReadonlyMap<string, boolean>>({
    source: this.filter,
    computation: () => new Map(),
  });
  /** While filtering: the path to each hit and the user's changes to it; the choice without a filter stays untouched. */
  private readonly filterOpen = computed<ReadonlySet<string>>(() => {
    const open = new Set(filterPathIds(this.shown(), this.filter()));
    this.filterToggles().forEach((isOpen, id) => isOpen ? open.add(id) : open.delete(id));
    return open;
  });
  private readonly openIds = computed<ReadonlySet<string>>(() =>
    this.filtering() ? this.filterOpen() : (this.opened() ?? this.defaultOpen()));

  isOpen(node: TreeNode): boolean {
    return this.openIds().has(node.id);
  }

  toggle(node: TreeNode): void {
    const open = !this.isOpen(node);
    if (this.filtering()) {
      this.filterToggles.update(toggles => new Map(toggles).set(node.id, open));
      return;
    }
    const next = new Set(this.openIds());
    if (open) {
      next.add(node.id);
    } else {
      next.delete(node.id);
    }
    this.opened.set(next);
  }

  openAll(): void {
    this.setAll(true);
  }

  closeAll(): void {
    this.setAll(false);
  }

  private setAll(open: boolean): void {
    if (this.filtering()) {
      this.filterToggles.set(new Map(treeIds(this.shown()).map(id => [id, open])));
    } else {
      this.opened.set(new Set(open ? treeIds(this.sorted()) : []));
    }
  }

  percent(progress: { done: number; total: number }): number {
    return progress.total ? Math.round(progress.done / progress.total * 100) : 0;
  }
}
