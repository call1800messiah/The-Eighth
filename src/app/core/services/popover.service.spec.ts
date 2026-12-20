import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { PopoverService } from './popover.service';
import { PanelService } from './panel.service';
import { AuthService } from './auth.service';

@Component({ selector: 'app-dummy', template: '' })
class DummyComponent {}

describe('PopoverService', () => {
  let popover: PopoverService;
  let panel: PanelService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: { user$: new BehaviorSubject<any>(null) } }],
    });
    popover = TestBed.inject(PopoverService);
    panel = TestBed.inject(PanelService);
  });

  it('opens a popover in the panel', () => {
    popover.showPopover('Notiz bearbeiten', DummyComponent, { id: 'n1' });
    TestBed.tick();
    expect(panel.content()).toEqual({ kind: 'popover', title: 'Notiz bearbeiten', component: DummyComponent, props: { id: 'n1' } });
    expect(popover.isPopoverVisible$.value).toBeTrue();
    expect(popover.popoverTitle$.value).toBe('Notiz bearbeiten');
  });

  it('closes the popover', () => {
    popover.showPopover('X', DummyComponent);
    popover.dismissPopover();
    TestBed.tick();
    expect(panel.content()).toBeNull();
    expect(popover.isPopoverVisible$.value).toBeFalse();
    expect(popover.popoverTitle$.value).toBe('');
  });

  it('leaves an open tool alone when dismissing', () => {
    panel.openTool('rolls');
    popover.dismissPopover();
    expect(panel.activeTool()).toBe('rolls');
  });
});
