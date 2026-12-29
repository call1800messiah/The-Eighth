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

  // docs/design/components/EnergyBar: one thick bar (te-tbar) everywhere,
  // name and value inside it, − / + beside it.
  it('shows the short code and current / max inside the bar', () => {
    render(24, 32);
    expect(el().querySelector('.te-tbar__track .te-tbar__label')!.textContent!.trim()).toBe('LeP');
    const value = el().querySelector('.te-tbar__track .te-tbar__value')!;
    expect(value.textContent!.replace(/s+/g, ' ').trim()).toBe('24 / 32');
    expect(value.querySelector('small')!.textContent!.trim()).toBe('/ 32');
  });

  it('opens quick entry by tapping the bar', () => {
    render(25, 32);
    const track = el().querySelector<HTMLButtonElement>('button.te-tbar__track')!;
    expect(track.getAttribute('aria-label')).toBe('Lebensenergie direkt eingeben, 25 von 32');
    expect(track.title).toBe('Antippen: Wert direkt eingeben');
    track.click();
    fixture.detectChanges();
    expect(el().querySelector('input')).not.toBeNull();
  });

  it('is a read-only meter without steppers for someone who may not change it', () => {
    render(10, 32, false);
    const track = el().querySelector('.te-tbar__track')!;
    expect(track.tagName).not.toBe('BUTTON');
    expect(track.getAttribute('role')).toBe('meter');
    expect(track.getAttribute('aria-label')).toBe('Lebensenergie');
    expect([track.getAttribute('aria-valuenow'), track.getAttribute('aria-valuemax')]).toEqual(['10', '32']);
    expect(el().querySelector('.te-step')).toBeNull();
  });

  it('labels karma KaP', () => {
    fixture = TestBed.createComponent(UiEnergyBarComponent);
    fixture.componentRef.setInput('attribute', { type: 'kep', current: 5, max: 10 });
    fixture.componentRef.setInput('label', 'Karmaenergie');
    fixture.detectChanges();
    expect(el().querySelector('.te-tbar__label')!.textContent!.trim()).toBe('KaP');
  });

  it('fills the track by current over max, in the colour of its type', () => {
    render(24, 32);
    expect(style('.te-tbar__fill')!.width).toBe('75%');
    expect(el().querySelector('.te-tbar')!.classList).toContain('ui-energy--lep');
    expect(el().textContent).toContain('24');
    expect(el().textContent).toContain('32');
  });

  it('shows the excess above max from the right, capped at the whole track', () => {
    render(40, 32);
    expect(style('.te-tbar__fill')!.width).toBe('100%');
    expect(style('.te-tbar__over')!.width).toBe('25%');
    render(100, 32);
    expect(style('.te-tbar__over')!.width).toBe('100%');
  });

  it('shows a value below zero from the left', () => {
    render(-8, 32);
    expect(style('.te-tbar__fill')!.width).toBe('0%');
    expect(style('.te-tbar__under')!.width).toBe('25%');
  });

  it('colours karma by its rules short code (kep)', () => {
    fixture = TestBed.createComponent(UiEnergyBarComponent);
    fixture.componentRef.setInput('attribute', { type: 'kep', current: 5, max: 10 });
    fixture.componentRef.setInput('label', 'Karmaenergie');
    fixture.detectChanges();
    expect(el().querySelector('.te-tbar')!.classList).toContain('ui-energy--kap');
  });

  it('focuses the quick entry when it opens', async () => {
    render(25, 32);
    button('Lebensenergie direkt eingeben, 25 von 32').click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(el().querySelector('input'));
  });

  it('draws no overlay within the range', () => {
    render(10, 32);
    expect(el().querySelector('.te-tbar__over')).toBeNull();
    expect(el().querySelector('.te-tbar__under')).toBeNull();
  });

  it('changes by one with − and +', () => {
    render(10, 32);
    button('Lebensenergie senken').click();
    button('Lebensenergie erhöhen').click();
    expect(values).toEqual([9, 10]);
  });

  const store = (current: number) => {
    fixture.componentRef.setInput('attribute', { type: 'lep', current, max: 32 });
    fixture.detectChanges();
  };

  it('counts quick taps on before the first one is stored', () => {
    render(30, 32);
    for (let i = 0; i < 3; i++) button('Lebensenergie senken').click();
    expect(values).toEqual([29, 28, 27]);
    store(29);
    expect(el().querySelector('.te-tbar__value')!.textContent).toContain('27');
    button('Lebensenergie senken').click();
    expect(values.at(-1)).toBe(26);
  });

  it('counts on from a value someone else set', () => {
    render(30, 32);
    button('Lebensenergie senken').click();
    store(29);
    store(20);
    button('Lebensenergie senken').click();
    store(12);
    button('Lebensenergie senken').click();
    expect(values).toEqual([29, 19, 11]);
  });

  it('shows the stored value again when a change was never saved', () => {
    jasmine.clock().install();
    try {
      render(30, 32);
      button('Lebensenergie senken').click();
      jasmine.clock().tick(5000);
      fixture.detectChanges();
      expect(el().querySelector('.te-tbar__value')!.textContent).toContain('30');
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('offers no change to someone who may not', () => {
    render(10, 32, false);
    expect(el().querySelectorAll('button').length).toBe(0);
  });

  it('takes a quick entry with a preview and saves it on Enter', () => {
    render(25, 32);
    button('Lebensenergie direkt eingeben, 25 von 32').click();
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
    button('Lebensenergie direkt eingeben, 25 von 32').click();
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
    button('Lebensenergie direkt eingeben, 25 von 32').click();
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
