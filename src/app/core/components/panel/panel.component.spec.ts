import { Component, EventEmitter, Input, NO_ERRORS_SCHEMA, Output } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { PanelComponent } from './panel.component';
import { PanelService } from '../../services/panel.service';
import { AuthService } from '../../services/auth.service';

@Component({ selector: 'app-form', template: '<p class="form">{{props?.name}}</p>', standalone: false })
class FormComponent {
  @Input() props: any;
  @Output() dismissPopover = new EventEmitter<boolean>();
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

  it('shows the Held tool with the person selector and stats', () => {
    panel.openTool('held');
    fixture.detectChanges();
    expect(element.querySelector('app-person-selector')).not.toBeNull();
    expect(element.querySelector('app-stats')).not.toBeNull();
  });

  it('shows the dice tools', () => {
    panel.openTool('dice');
    fixture.detectChanges();
    expect(element.querySelectorAll('app-quick-dice').length).toBe(2);
    expect(element.querySelector('app-hit-location-die')).not.toBeNull();
  });

  it('creates a popover form with its props', () => {
    panel.openPopover('Bearbeiten', FormComponent, { name: 'Katun' });
    fixture.detectChanges();
    expect(element.querySelector('.form')?.textContent).toBe('Katun');
  });

  it('closes when the form dismisses itself', () => {
    panel.openPopover('Bearbeiten', FormComponent, { name: 'Katun' });
    fixture.detectChanges();
    const form = fixture.debugElement.query(el => el.componentInstance instanceof FormComponent).componentInstance as FormComponent;
    form.dismissPopover.emit(true);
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
});
