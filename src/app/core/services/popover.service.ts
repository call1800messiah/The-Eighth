import { Injectable, Type, effect, inject } from '@angular/core';
import { BehaviorSubject, Subject } from 'rxjs';

import { PanelService } from './panel.service';

/**
 * The edit forms' entry point, kept for its callers: forms now open in the
 * right panel (PanelService).
 */
@Injectable({
  providedIn: 'root'
})
export class PopoverService {
  private panel = inject(PanelService);

  isPopoverVisible$ = new BehaviorSubject<boolean>(false);
  popoverTitle$ = new BehaviorSubject<string>('');
  popoverComponent$ = new Subject<[Type<unknown>, unknown]>();

  constructor() {
    effect(() => {
      const content = this.panel.content();
      const isPopover = content?.kind === 'popover';
      this.isPopoverVisible$.next(isPopover);
      this.popoverTitle$.next(isPopover ? content.title : '');
    });
  }


  dismissPopover() {
    if (this.panel.content()?.kind === 'popover') {
      this.panel.close();
    }
  }


  showPopover<T>(title: string, component: Type<unknown>, props: T = {} as T) {
    if (this.panel.openPopover(title, component, props)) {
      this.popoverComponent$.next([component, props]);
    }
  }
}
