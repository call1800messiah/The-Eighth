import { Directive, ElementRef, afterNextRender, inject } from '@angular/core';

/**
 * Focuses a field as soon as it is shown and selects its value, so typing
 * replaces it at once (the initiative on a combatant card, then Enter saves).
 * Runs after the first render, when the field's bound value is in place.
 */
@Directive({
  selector: '[appFocusOnInit]',
})
export class FocusOnInitDirective {
  constructor() {
    const element = inject<ElementRef<HTMLInputElement>>(ElementRef).nativeElement;
    afterNextRender(() => {
      element.focus();
      element.select?.();
    });
  }
}
