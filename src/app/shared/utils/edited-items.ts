import { computed, signal } from '@angular/core';

/**
 * The items of a list that are being edited in place, as they were when
 * editing began. The list shows these instead of the live ones, so a change
 * from elsewhere cannot reset, move or remove a card with typed text in it.
 */
export class EditedItems<T extends { id: string }> {
  private readonly held = signal<ReadonlyMap<string, T>>(new Map());

  readonly any = computed(() => this.held().size > 0);

  has(id: string): boolean {
    return this.held().has(id);
  }

  start(item: T): void {
    this.held.update(held => new Map(held).set(item.id, item));
  }

  stop(id: string): void {
    this.held.update(held => new Map([...held].filter(([key]) => key !== id)));
  }

  /** The live items with the edited ones held; one that is gone comes last. */
  hold(items: readonly T[]): T[] {
    const held = this.held();
    const live = new Set(items.map(item => item.id));
    return [
      ...items.map(item => held.get(item.id) ?? item),
      ...[...held.values()].filter(item => !live.has(item.id)),
    ];
  }
}
