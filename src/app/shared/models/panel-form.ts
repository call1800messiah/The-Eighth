import { EventEmitter } from '@angular/core';

/**
 * A form opened in the right panel (PanelService.openForm): it gets its
 * props, emits closeForm when it is done, and dirtyChange while it has input.
 */
export interface PanelForm {
  props: any;
  closeForm: EventEmitter<boolean>;
  dirtyChange?: EventEmitter<boolean>;
}
