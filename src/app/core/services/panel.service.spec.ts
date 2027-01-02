import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { PanelService } from './panel.service';
import { AuthService } from './auth.service';

@Component({ selector: 'app-dummy', template: '' })
class DummyComponent {}

describe('PanelService', () => {
  let panel: PanelService;
  let user$: BehaviorSubject<any>;

  beforeEach(() => {
    user$ = new BehaviorSubject<any>({ id: 'gm-1', isGM: true });
    TestBed.configureTestingModule({
      providers: [{ provide: AuthService, useValue: { user$ } }],
    });
    panel = TestBed.inject(PanelService);
  });

  it('opens a tool', () => {
    panel.openTool('dice');
    expect(panel.content()).toEqual({ kind: 'tool', tool: 'dice', title: 'Würfeln' });
    expect(panel.activeTool()).toBe('dice');
    expect(panel.isOpen()).toBeTrue();
  });

  it('closes when the open tool is chosen again', () => {
    panel.openTool('dice');
    panel.openTool('dice');
    expect(panel.content()).toBeNull();
    expect(panel.isOpen()).toBeFalse();
  });

  it('closes for a page it would cover, and stays when docked', () => {
    const matchMedia = spyOn(window, 'matchMedia').and.returnValue({ matches: true } as MediaQueryList);
    panel.openTool('search');
    panel.closeUnlessDocked();
    expect(panel.activeTool()).toBe('search');
    matchMedia.and.returnValue({ matches: false } as MediaQueryList);
    panel.closeUnlessDocked();
    expect(panel.content()).toBeNull();
  });

  it('replaces one tool with another', () => {
    panel.openTool('dice');
    panel.openTool('rolls');
    expect(panel.activeTool()).toBe('rolls');
  });

  it('returns from a form to the view it was opened from', () => {
    expect(panel.openView('Ork', DummyComponent, { combatantId: 'c1' })).toBeTrue();
    const view = panel.content();
    expect(view).toEqual({ kind: 'view', title: 'Ork', component: DummyComponent, props: { combatantId: 'c1' } });
    panel.openForm('Werte', DummyComponent);
    expect(panel.openView('Goblin', DummyComponent)).toBeFalse();
    panel.close();
    expect(panel.content()).toEqual(view);
    panel.close();
    expect(panel.content()).toBeNull();
  });

  it('returns from a rule to the view it was opened from, also after editing the rule', () => {
    panel.openView('Ork', DummyComponent, { combatantId: 'c1' });
    const view = panel.content();
    panel.openRule('r', 'p', true);
    expect(panel.keepHeld()).toBeFalsy();
    panel.openForm('Bearbeiten', DummyComponent, {}, panel.rule());
    panel.close();
    expect(panel.content()?.kind).toBe('rule');
    panel.close();
    expect(panel.content()).toEqual(view);
  });

  it('just closes a rule opened from a page', () => {
    panel.openTool('held');
    panel.openRule('r', 'p', false);
    panel.close();
    expect(panel.content()).toBeNull();
  });

  it('closes a view when the viewer is no longer GM', () => {
    panel.openView('Ork', DummyComponent);
    user$.next({ id: 'gm-1', isGM: false });
    expect(panel.content()).toBeNull();
  });

  it('lets a form replace a tool', () => {
    panel.openTool('held');
    expect(panel.openForm('X', DummyComponent, { a: 1 })).toBeTrue();
    expect(panel.content()).toEqual({ kind: 'form', title: 'X', component: DummyComponent, props: { a: 1 } });
    expect(panel.activeTool()).toBeNull();
  });

  it('reports an open form at once and its closing too', () => {
    panel.openForm('X', DummyComponent);
    expect(panel.formOpen$.value).toBeTrue();
    panel.close();
    expect(panel.formOpen$.value).toBeFalse();
  });

  it('refuses a second form while one is open', () => {
    spyOn(console, 'error');
    panel.openForm('First', DummyComponent, { a: 1 });
    expect(panel.openForm('Second', DummyComponent)).toBeFalse();
    expect(panel.content()?.title).toBe('First');
    expect(console.error).toHaveBeenCalled();
  });

  it('closes', () => {
    panel.openTool('rolls');
    panel.close();
    expect(panel.content()).toBeNull();
  });

  it('closes an open form when the same user stops being GM', () => {
    panel.openForm('X', DummyComponent);
    user$.next({ id: 'gm-1', isGM: false });
    expect(panel.content()).toBeNull();
  });

  it('keeps a tool open when the same user stops being GM', () => {
    panel.openTool('rolls');
    user$.next({ id: 'gm-1', isGM: false });
    expect(panel.activeTool()).toBe('rolls');
  });

  it('opens notes as an active tool and lets its button close the panel', () => {
    panel.openTool('notes');
    const content = panel.content();
    expect(content?.kind).toBe('form');
    expect(panel.activeTool()).toBe('notes');
    expect(panel.openTool('notes')).toBeTrue();
    expect(panel.content()).toBeNull();
  });

  it('drops the rule and its Held return path when the user signs out during editing', () => {
    panel.openTool('held');
    panel.openRule('r', 'p', true);
    panel.openForm('Bearbeiten', DummyComponent, {}, panel.rule());
    expect(panel.keepHeld()).toBeTrue();
    user$.next(null);
    expect(panel.content()).toBeNull();
    expect(panel.keepHeld()).toBeFalsy();
  });

  it('closes everything when the user signs out', () => {
    panel.openTool('rolls');
    user$.next(null);
    expect(panel.content()).toBeNull();
  });

  it('closes an open form when another user signs in', () => {
    panel.openForm('X', DummyComponent, { id: 'n1' });
    user$.next({ id: 'player-2', isGM: false });
    expect(panel.content()).toBeNull();
  });

  it('refuses a tool while a form is open, so the form is not lost', () => {
    panel.openForm('X', DummyComponent, { a: 1 });
    expect(panel.openTool('dice')).toBeFalse();
    expect(panel.content()?.title).toBe('X');
  });

  it('reports a tool it opened', () => {
    expect(panel.openTool('dice')).toBeTrue();
  });
});
