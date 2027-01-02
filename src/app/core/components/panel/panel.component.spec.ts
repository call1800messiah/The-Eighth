import { Component, EventEmitter, Input, NO_ERRORS_SCHEMA, Output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { PanelComponent } from './panel.component';
import { PanelService } from '../../services/panel.service';
import { AuthService } from '../../services/auth.service';

@Component({ selector: 'app-form', template: '<p class="form">{{props?.name}}</p>', standalone: false })
class FormComponent {
  @Input() props: any;
  @Output() closeForm = new EventEmitter<boolean>();
}

describe('PanelComponent', () => {
  let fixture: ComponentFixture<PanelComponent>;
  let panel: PanelService;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [PanelComponent, FormComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [{ provide: AuthService, useValue: { user$: new BehaviorSubject<any>(null) } }],
    }).compileComponents();
    panel = TestBed.inject(PanelService);
    fixture = TestBed.createComponent(PanelComponent);
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  it('shows the title of what is open', () => {
    panel.openTool('rolls');
    fixture.detectChanges();
    expect(element.querySelector('h2')?.textContent).toContain('Würfe');
    expect(element.querySelector('app-recent-rolls')).not.toBeNull();
  });

  it('shows the Held tool with the character picker', () => {
    panel.openTool('held');
    fixture.detectChanges();
    expect(element.querySelector('app-person-selector')).not.toBeNull();
  });

  it('keeps Held mounted behind rule details and returns to it on Escape', () => {
    panel.openTool('held');
    fixture.detectChanges();
    const hero = element.querySelector('app-person-selector');
    expect(panel.openRule('r', 'p', true)).toBeTrue();
    fixture.detectChanges();
    expect(hero.parentElement.hidden).toBeTrue();
    expect(element.querySelector('app-rule-card')).toBeTruthy();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(element.querySelector('app-person-selector')).toBe(hero);
    expect(hero.parentElement.hidden).toBeFalse();
    expect(panel.activeTool()).toBe('held');
  });

  it('protects unsaved changes when a rule is requested', () => {
    panel.openForm('Bearbeiten', FormComponent);
    expect(panel.openRule('r', 'p', false)).toBeFalse();
    expect(panel.content()?.kind).toBe('form');
  });

  it('shows the dice tools', () => {
    panel.openTool('dice');
    fixture.detectChanges();
    expect(element.querySelectorAll('app-quick-dice').length).toBe(2);
    expect(element.querySelector('app-hit-location-die')).not.toBeNull();
  });

  it('creates a form with its props', () => {
    panel.openForm('Bearbeiten', FormComponent, { name: 'Katun' });
    fixture.detectChanges();
    expect(element.querySelector('.form')?.textContent).toBe('Katun');
  });

  it('closes when the form dismisses itself', () => {
    panel.openForm('Bearbeiten', FormComponent, { name: 'Katun' });
    fixture.detectChanges();
    const form = fixture.debugElement.query(el => el.componentInstance instanceof FormComponent).componentInstance as FormComponent;
    form.closeForm.emit(true);
    expect(panel.content()).toBeNull();
  });

  it('closes with its close button', () => {
    panel.openTool('rolls');
    fixture.detectChanges();
    (element.querySelector('button[aria-label="Schließen"]') as HTMLButtonElement).click();
    expect(panel.content()).toBeNull();
  });

  it('closes on Escape', () => {
    panel.openTool('rolls');
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(panel.content()).toBeNull();
  });

  it('leaves Escape to a component that handled it (e.g. an editor suggestion)', () => {
    panel.openForm('Bearbeiten', FormComponent, { name: 'Katun' });
    fixture.detectChanges();
    const event = new KeyboardEvent('keydown', { key: 'Escape', cancelable: true });
    event.preventDefault();
    document.dispatchEvent(event);
    expect(panel.content()).not.toBeNull();
  });

  it('does not close a form on Escape while typing in it', () => {
    panel.openForm('Bearbeiten', FormComponent, { name: 'Katun' });
    fixture.detectChanges();
    const input = document.createElement('input');
    element.appendChild(input);
    input.focus();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(panel.content()).not.toBeNull();
    input.remove();
  });

  it('keeps the sounds playing while other tools are shown or the panel is closed', () => {
    panel.openTool('sounds');
    fixture.detectChanges();
    expect(element.querySelector('app-audio-player-list')).not.toBeNull();
    panel.openTool('rolls');
    fixture.detectChanges();
    expect(element.querySelector('app-audio-player-list')).not.toBeNull();
    panel.close();
    fixture.detectChanges();
    expect(element.querySelector('app-audio-player-list')).not.toBeNull();
  });

  it('shows only the sounds body while Sounds is open, so the clips start at the top', () => {
    panel.openTool('sounds');
    fixture.detectChanges();
    const shown = Array.from(element.querySelectorAll<HTMLElement>('.panel__body')).filter(body => !body.hidden);
    expect(shown.length).toBe(1);
    expect(shown[0].classList).toContain('panel__sounds');
  });

  it('never closes a form on Escape, wherever the focus is', () => {
    panel.openForm('Bearbeiten', FormComponent, { name: 'Katun' });
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(panel.content()).not.toBeNull();
  });
});
