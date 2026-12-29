import { ComponentFixture, TestBed } from '@angular/core/testing';

import { provideRouter } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { UiPreviewComponent } from './ui-preview.component';
import { LookupService } from '../../core/services/lookup.service';
import { MentionService } from '../../core/services/mention.service';
import { SpotifyService } from '../../core/services/spotify/spotify.service';
import { RulesService } from '../../rules/services/rules.service';
import { NavigationService } from '../../core/services/navigation.service';
import { SAMPLE_DICE } from './ui-preview.samples';

describe('UiPreviewComponent', () => {
  let fixture: ComponentFixture<UiPreviewComponent>;
  let element: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UiPreviewComponent],
      providers: [
        provideRouter([]),
        { provide: MentionService, useValue: { resolve: () => of(() => null) } },
        { provide: LookupService, useValue: { open: () => true } },
        { provide: SpotifyService, useValue: { connected$: new BehaviorSubject(false) } },
        { provide: RulesService, useValue: { getRulesConfig: () => Promise.resolve({ allowedAttributes: [
          { shortCode: 'lep', name: 'Lebensenergie', displayStyle: 'bar', order: 10 },
          { shortCode: 'aup', name: 'Ausdauer', displayStyle: 'bar', order: 11 },
          { shortCode: 'asp', name: 'Astralenergie', displayStyle: 'bar', order: 12 },
          { shortCode: 'mu', name: 'Mut', displayStyle: 'number', order: 1, rollType: 'attribute', group: 'main' },
          { shortCode: 'kl', name: 'Klugheit', displayStyle: 'number', order: 2, rollType: 'attribute', group: 'main' },
        ] }) } },
      ],
    }).compileComponents();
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
    '.te-seg [aria-pressed="true"]', '.te-ini--now', '.te-ini__acted', '.te-you', '.te-health--critical',
    '.te-switch[role="switch"]', '.te-check', '.te-checkbox', '.te-token', '.te-token__tag',
    'ui-entity-view .facts', '.te-title', '.te-page', '.te-section', '.te-entry', '.te-body', '.te-small', '.te-label',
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

  for (const selector of ['ui-avatar .ui-avatar', 'ui-access button', 'ui-page-header .ui-hero', 'ui-tree .ui-tree__row',
    'ui-timeline li', 'ui-image-grid .ui-tile', 'ui-image-widget .ui-thumbs button', '.te-sp', '.te-spq__next', '.te-splabel', 'ui-info-widget .ui-entry', 'ui-info-add button', 'ui-access-popover li']) {
    it(`shows the sample ${selector}`, () => {
      expect(element.querySelector(selector)).withContext(selector).not.toBeNull();
    });
  }

  it('centres the text of the Spotify label in its pill', () => {
    expect(getComputedStyle(element.querySelector('.te-splabel')!).lineHeight).toBe('30px');
  });

  it('switches the text size for the page and resets it when leaving', () => {
    const chip = Array.from(element.querySelectorAll<HTMLButtonElement>('.te-chip')).find(b => b.textContent!.trim() === '16 px')!;
    chip.click();
    expect(document.documentElement.style.fontSize).toBe('16px');
    fixture.destroy();
    expect(document.documentElement.style.fontSize).toBe('');
  });

  it('shows the energy and image picker samples once they have loaded', async () => {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
    expect(element.querySelectorAll('ui-energy-strip ui-energy-bar').length).toBeGreaterThan(0);
    expect(element.querySelector('ui-image-picker .ui-pick button')).not.toBeNull();
  });

  it('shows the values, and a tap rolls into the last roll', async () => {
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
    expect(element.querySelectorAll('ui-values .ui-values__tiles .te-value').length).toBeGreaterThan(0);
    expect(element.querySelector('ui-values ui-rule-row')).not.toBeNull();
    element.querySelector<HTMLButtonElement>('ui-values button[aria-label="Mechanik würfeln, Wert 23"]')!.click();
    fixture.detectChanges();
    expect(element.querySelector('ui-last-roll .ui-last__name')!.textContent).toContain('Mechanik');
  });

  // Inside the app shell: the shell's main pane frames, scrolls and titles
  // the page; the preview adds no second frame or scroll area.
  it('leaves frame and scrolling to the shell', () => {
    expect(getComputedStyle(element).overflowY).not.toBe('auto');
    expect(element.querySelectorAll('.pane').length).toBe(1);
    expect(element.querySelector('.pane ui-values')).toBeNull();
    expect(element.querySelector('h1.te-page')).toBeNull();
  });

  it('names the page in the shell title line', () => {
    expect(TestBed.inject(NavigationService).pageLabel$.value).toBe('Bausteine');
  });

  // Reported: the stand-in dice failed this check, which DSA 4 passes.
  it('rolls the samples by the real edition 4 rules, also for a talent value of 0', () => {
    spyOn(Math, 'random').and.returnValues(0.1, 0.05, 0.35);
    const check = SAMPLE_DICE.skillCheck(15, 15, 13, 0, -2);
    expect(check.dice).toEqual([2, 1, 7]);
    expect(check.result).toBe(1);
    expect(check.success).toBeTrue();
  });
});
