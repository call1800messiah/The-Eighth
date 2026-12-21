import { DOCUMENT, Directive, ElementRef, OnDestroy, OnInit, inject } from '@angular/core';

/**
 * Moves a full-screen overlay's host element to <body>. Pages render inside
 * the shell's main pane, which is its own stacking context (so page overlays
 * stay under the shell's sheets); an overlay that covers the whole viewport,
 * shell included, has to leave it. Use as a host directive.
 */
@Directive({ selector: '[appBodyLayer]' })
export class BodyLayerDirective implements OnInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);

  ngOnInit(): void {
    this.document.body.appendChild(this.host);
  }

  ngOnDestroy(): void {
    this.host.remove();
  }
}
