import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { BarComponent } from './bar.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';

describe('BarComponent', () => {
  let component: BarComponent;
  let fixture: ComponentFixture<BarComponent>;

  const width = (selector: string) =>
    (fixture.nativeElement.querySelector(selector) as HTMLElement).style.width;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [BarComponent],
      providers: createComponentTestProviders(),
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(BarComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('bar', { type: 'lep', current: 10, max: 20 });
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('should size the bar by current / max', () => {
    expect(width('.bar')).toBe('50%');
    expect(width('.extra-bar')).toBe('0px');
  });

  // A @for that tracks bars by type reuses this component and only swaps
  // the input, so the width has to follow the input, not just the first one.
  it('should follow a new bar value on the same component', () => {
    fixture.componentRef.setInput('bar', { type: 'lep', current: 5, max: 20 });
    fixture.detectChanges();
    expect(width('.bar')).toBe('25%');
  });

  it('should show and then clear the overflow part', () => {
    fixture.componentRef.setInput('bar', { type: 'lep', current: -5, max: 20 });
    fixture.detectChanges();
    expect(width('.bar')).toBe('0px');
    expect(width('.extra-bar')).toBe('25%');

    fixture.componentRef.setInput('bar', { type: 'lep', current: 15, max: 20 });
    fixture.detectChanges();
    expect(width('.extra-bar')).toBe('0px');
  });
});
