import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UiEnergyBarComponent } from './energy-bar.component';

describe('UiEnergyBarComponent', () => {
  let fixture: ComponentFixture<UiEnergyBarComponent>;
  let values: number[];
  const el = () => fixture.nativeElement as HTMLElement;
  const style = (selector: string) => (el().querySelector(selector) as HTMLElement | null)?.style;

  function render(current: number, max: number, canChange = true) {
    fixture = TestBed.createComponent(UiEnergyBarComponent);
    fixture.componentRef.setInput('attribute', { type: 'lep', current, max });
    fixture.componentRef.setInput('label', 'Lebensenergie');
    fixture.componentRef.setInput('canChange', canChange);
    values = [];
    fixture.componentInstance.valueChange.subscribe(v => values.push(v));
    fixture.detectChanges();
  }

  const button = (label: string) => Array.from(el().querySelectorAll<HTMLButtonElement>('button'))
    .find(b => b.textContent!.trim() === label || b.getAttribute('aria-label') === label)!;

  it('fills the track by current over max, in the colour of its type', () => {
    render(24, 32);
    expect(style('.ui-energy__fill')!.width).toBe('75%');
    expect(el().querySelector('.ui-energy')!.classList).toContain('ui-energy--lep');
    expect(el().textContent).toContain('24');
    expect(el().textContent).toContain('32');
  });

  it('shows the excess above max from the right, capped at the whole track', () => {
    render(40, 32);
    expect(style('.ui-energy__fill')!.width).toBe('100%');
    expect(style('.ui-energy__over')!.width).toBe('25%');
    render(100, 32);
    expect(style('.ui-energy__over')!.width).toBe('100%');
  });

  it('shows a value below zero from the left', () => {
    render(-8, 32);
    expect(style('.ui-energy__fill')!.width).toBe('0%');
    expect(style('.ui-energy__under')!.width).toBe('25%');
  });

  it('colours karma by its rules short code (kep)', () => {
    fixture = TestBed.createComponent(UiEnergyBarComponent);
    fixture.componentRef.setInput('attribute', { type: 'kep', current: 5, max: 10 });
    fixture.componentRef.setInput('label', 'Karmaenergie');
    fixture.detectChanges();
    expect(el().querySelector('.ui-energy')!.classList).toContain('ui-energy--kap');
  });

  it('focuses the quick entry when it opens', async () => {
    render(25, 32);
    button('Lebensenergie ändern').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el().querySelector('input'));
  });

  it('draws no overlay within the range', () => {
    render(10, 32);
    expect(el().querySelector('.ui-energy__over')).toBeNull();
    expect(el().querySelector('.ui-energy__under')).toBeNull();
  });

  it('changes by one with − and +', () => {
    render(10, 32);
    button('Lebensenergie −1').click();
    button('Lebensenergie +1').click();
    expect(values).toEqual([9, 11]);
  });

  it('offers no change to someone who may not', () => {
    render(10, 32, false);
    expect(el().querySelectorAll('button').length).toBe(0);
  });

  it('takes a quick entry with a preview and saves it on Enter', () => {
    render(25, 32);
    button('Lebensenergie ändern').click();
    fixture.detectChanges();
    const input = el().querySelector('input') as HTMLInputElement;
    input.value = '-7';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el().querySelector('.ui-energy__preview')!.textContent).toContain('18 / 32');
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    fixture.detectChanges();
    expect(values).toEqual([18]);
    expect(el().querySelector('input')).toBeNull();
  });

  it('cancels a quick entry on Escape', () => {
    render(25, 32);
    button('Lebensenergie ändern').click();
    fixture.detectChanges();
    const input = el().querySelector('input') as HTMLInputElement;
    input.value = '+3';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(values).toEqual([]);
    expect(el().querySelector('input')).toBeNull();
  });

  it('cannot save a bad quick entry', () => {
    render(25, 32);
    button('Lebensenergie ändern').click();
    fixture.detectChanges();
    const input = el().querySelector('input') as HTMLInputElement;
    input.value = '--3';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(button('Speichern').disabled).toBeTrue();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(values).toEqual([]);
  });
});
