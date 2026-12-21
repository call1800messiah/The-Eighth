import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { BodyLayerDirective } from './body-layer.directive';

@Component({ selector: 'app-overlay', template: '<p>Overlay</p>', hostDirectives: [BodyLayerDirective] })
class OverlayComponent {}

@Component({ selector: 'app-host', imports: [OverlayComponent], template: '<main>@if (open()) { <app-overlay /> }</main>' })
class HostComponent {
  open = signal(true);
}

describe('BodyLayerDirective', () => {
  it('moves the host to the body, out of the page and its stacking context', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    const overlay = document.querySelector('app-overlay')!;
    expect(overlay.parentElement).toBe(document.body);
    expect(fixture.nativeElement.querySelector('main app-overlay')).toBeNull();
  });

  it('removes it again when the overlay goes away', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    fixture.componentInstance.open.set(false);
    fixture.detectChanges();
    expect(document.querySelector('app-overlay')).toBeNull();
  });

  it('removes it when the page goes away', () => {
    const fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    fixture.destroy();
    expect(document.querySelector('app-overlay')).toBeNull();
  });
});
