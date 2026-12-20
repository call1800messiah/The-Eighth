import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UiPreviewComponent } from './ui-preview.component';

describe('UiPreviewComponent', () => {
  let fixture: ComponentFixture<UiPreviewComponent>;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [UiPreviewComponent] }).compileComponents();
    fixture = TestBed.createComponent(UiPreviewComponent);
    fixture.detectChanges();
    element = fixture.nativeElement;
  });

  const selectors = [
    '.te-btn--primary', '.te-btn--secondary', '.te-btn--ghost', '.te-btn--sm',
    '.te-icon', '.te-icon--info', '.te-value', '.te-step', '.te-add',
    '.te-chip[aria-pressed="true"]', '.te-chip[aria-pressed="false"]',
    '.te-toggle', '.te-tool',
    '.te-field', '.te-input', '.te-select', '.te-textarea', '.te-error[role="alert"]',
    '.te-switch[role="switch"]', '.te-check', '.te-checkbox', '.te-token', '.te-token__tag',
    '.te-title', '.te-page', '.te-section', '.te-entry', '.te-body', '.te-small', '.te-label',
  ];

  for (const selector of selectors) {
    it(`shows ${selector}`, () => {
      expect(element.querySelector(selector)).withContext(selector).not.toBeNull();
    });
  }

  it('gives every icon-only button an aria-label', () => {
    const icons = Array.from(element.querySelectorAll('.te-icon, .te-toggle, .te-step'));
    expect(icons.length).toBeGreaterThan(0);
    for (const icon of icons) {
      expect(icon.getAttribute('aria-label')).withContext(icon.outerHTML).toBeTruthy();
    }
  });

  it('shows an indeterminate checkbox', () => {
    const boxes = Array.from(element.querySelectorAll<HTMLInputElement>('input[type="checkbox"]'));
    expect(boxes.some(box => box.indeterminate)).toBeTrue();
  });

  it('shows a glass pane sample', () => {
    expect(element.querySelector('.pane')).not.toBeNull();
  });
});
