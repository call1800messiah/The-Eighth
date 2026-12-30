import { ElementRef, Injector, Signal, afterNextRender, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';

/**
 * For lists whose items have no page of their own: a link to one lands on the
 * list (`/notes?note=<id>`). Returns the linked id, calls `clearFilter` since
 * a filter could hide the item, and scrolls to its element (`data-id`) once
 * it has loaded. Call it in an injection context.
 */
export function linkedItem(param: string, items: Signal<readonly { id: string }[]>, clearFilter: () => void): Signal<string | null> {
  const element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  const injector = inject(Injector);
  const linked = signal<string | null>(null);
  let scrolledTo: string | null = null;

  inject(ActivatedRoute).queryParamMap.pipe(takeUntilDestroyed()).subscribe(params => {
    const id = params.get(param);
    linked.set(id);
    scrolledTo = null;
    if (id) clearFilter();
  });

  effect(() => {
    const id = linked();
    if (!id || id === scrolledTo || !items().some(item => item.id === id)) return;
    scrolledTo = id;
    afterNextRender(() => {
      element.querySelector(`[data-id="${CSS.escape(id)}"]`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, { injector });
  });

  return linked.asReadonly();
}
