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

  // Global cursor rule (base/_interaction.scss): disabled wins over pointer/text.
  it('shows not-allowed on a disabled checkbox', () => {
    const box = element.querySelector<HTMLInputElement>('.te-check input:disabled')!;
    expect(getComputedStyle(box).cursor).toBe('not-allowed');
  });

  it('shows not-allowed on a disabled text input', () => {
    const input = element.querySelector<HTMLInputElement>('.te-input:disabled')!;
    expect(getComputedStyle(input).cursor).toBe('not-allowed');
  });

  it('keeps the pointer on an enabled checkbox and the text cursor on an enabled input', () => {
    expect(getComputedStyle(element.querySelector('.te-check input:not(:disabled)')!).cursor).toBe('pointer');
    expect(getComputedStyle(element.querySelector('.te-input:not(:disabled)')!).cursor).toBe('text');
  });

  it('resolves tint() in component styles', () => {
    const swatch = element.querySelector<HTMLElement>('.swatch--tint')!;
    expect(getComputedStyle(swatch).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
  });

  it('draws the pane ornament behind the pane content', () => {
    const pane = element.querySelector<HTMLElement>('.pane')!;
    expect(getComputedStyle(pane).isolation).toBe('isolate');
    expect(getComputedStyle(pane, '::before').zIndex).toBe('-1');
  });
});
