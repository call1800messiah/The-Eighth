import { Injectable, Type, inject } from '@angular/core';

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

  /** Whether a form is open; updated at once, so its current value is reliable. */
  readonly isPopoverVisible$ = this.panel.formOpen$;


  /** False while another form is open, which showPopover() would not replace. */
  canShow(): boolean {
    return this.panel.canOpenForm();
  }


  dismissPopover() {
    if (this.panel.content()?.kind === 'popover') {
      this.panel.close();
    }
  }


  showPopover<T>(title: string, component: Type<unknown>, props: T = {} as T) {
    this.panel.openPopover(title, component, props);
  }
}
