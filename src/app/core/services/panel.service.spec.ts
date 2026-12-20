import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { PanelService } from './panel.service';
import { AuthService } from './auth.service';
import { EditNoteComponent } from '../../notes/components/edit-note/edit-note.component';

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

  it('replaces one tool with another', () => {
    panel.openTool('dice');
    panel.openTool('rolls');
    expect(panel.activeTool()).toBe('rolls');
  });

  it('lets a popover replace a tool', () => {
    panel.openTool('held');
    expect(panel.openPopover('X', DummyComponent, { a: 1 })).toBeTrue();
    expect(panel.content()).toEqual({ kind: 'popover', title: 'X', component: DummyComponent, props: { a: 1 } });
    expect(panel.activeTool()).toBeNull();
  });

  it('refuses a second popover while one is open', () => {
    spyOn(console, 'error');
    panel.openPopover('First', DummyComponent, { a: 1 });
    expect(panel.openPopover('Second', DummyComponent)).toBeFalse();
    expect(panel.content()?.title).toBe('First');
    expect(console.error).toHaveBeenCalled();
  });

  it('closes', () => {
    panel.openTool('rolls');
    panel.close();
    expect(panel.content()).toBeNull();
  });

  it('closes an open popover when the GM changes', () => {
    panel.openPopover('X', DummyComponent);
    user$.next({ id: 'player-1', isGM: false });
    expect(panel.content()).toBeNull();
  });

  it('keeps a tool open when the GM changes', () => {
    panel.openTool('rolls');
    user$.next({ id: 'player-1', isGM: false });
    expect(panel.activeTool()).toBe('rolls');
  });

  it('opens the note form for the notes tool', () => {
    panel.openTool('notes');
    const content = panel.content();
    expect(content?.kind).toBe('popover');
    expect(content?.title).toBe('Neue Notiz');
    expect(content?.kind === 'popover' && content.component).toBe(EditNoteComponent);
  });
});
