import { Directive, ElementRef, computed, inject, input } from '@angular/core';

import { LookupRef, lookupUrl } from '../../core/models/lookup';
import { LookupService } from '../../core/services/lookup.service';
import { isPlainClick } from '../utils/plain-click';

/**
 * A link to an entry that opens in the lookup panel; with Ctrl, Cmd or the
 * middle button it opens the entry's page. Inside the panel it extends the
 * trail.
 */
@Directive({
  selector: 'a[entityLink]',
  host: { '[attr.href]': 'href()', '(click)': 'open($event)' },
})
export class EntityLinkDirective {
  private readonly lookup = inject(LookupService);
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  readonly entityLink = input.required<LookupRef>();
  protected readonly href = computed(() => lookupUrl(this.entityLink()));

  open(event: MouseEvent): void {
    if (!isPlainClick(event)) return;
    event.preventDefault();
    this.lookup.open(this.entityLink(), { extend: !!this.element.closest('app-lookup-panel') });
  }
}
