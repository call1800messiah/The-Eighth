import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UiEnergyStripComponent } from './energy-strip.component';
import { RulesService } from '../../../rules/services/rules.service';

describe('UiEnergyStripComponent', () => {
  let fixture: ComponentFixture<UiEnergyStripComponent>;
  let events: { change: any[]; remove: string[]; add: string[] };
  const el = () => fixture.nativeElement as HTMLElement;
  const rules = {
    getRulesConfig: () => Promise.resolve({ allowedAttributes: [
      { shortCode: 'mu', name: 'Mut', displayStyle: 'number', order: 1 },
      { shortCode: 'asp', name: 'Astralenergie', displayStyle: 'bar', order: 12 },
      { shortCode: 'lep', name: 'Lebensenergie', displayStyle: 'bar', order: 10 },
      { shortCode: 'aup', name: 'Ausdauer', displayStyle: 'bar', order: 11 },
    ] }),
  };

  async function render(canEdit = true) {
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: RulesService, useValue: rules }] });
    fixture = TestBed.createComponent(UiEnergyStripComponent);
    fixture.componentRef.setInput('attributes', [
      { type: 'asp', current: 10, max: 20 },
      { type: 'mu', current: 13, max: 13 },
      { type: 'lep', current: 24, max: 32 },
    ]);
    fixture.componentRef.setInput('canChange', true);
    fixture.componentRef.setInput('canEdit', canEdit);
    events = { change: [], remove: [], add: [] };
    fixture.componentInstance.change.subscribe(e => events.change.push(e));
    fixture.componentInstance.remove.subscribe(e => events.remove.push(e));
    fixture.componentInstance.add.subscribe(e => events.add.push(e));
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve));
    fixture.detectChanges();
  }

  const button = (label: string) => Array.from(el().querySelectorAll<HTMLButtonElement>('button'))
    .find(b => b.textContent!.trim() === label || b.getAttribute('aria-label') === label)!;

  it('shows a bar per energy the character has, in the rules order, and nothing else', async () => {
    await render();
    const labels = Array.from(el().querySelectorAll('ui-energy-bar .te-tbar__label')).map(n => n.textContent!.trim());
    expect(labels).toEqual(['LeP', 'AsP']);
  });

  it('reports a changed value from a bar', async () => {
    await render();
    button('Lebensenergie senken').click();
    expect(events.change).toEqual([{ type: 'lep', current: 23 }]);
  });

  it('edits current, max and removal in edit mode', async () => {
    await render();
    button('Energien bearbeiten').click();
    fixture.detectChanges();
    const max = el().querySelector<HTMLInputElement>('input[aria-label="Lebensenergie Maximum"]')!;
    max.value = '35';
    max.dispatchEvent(new Event('change'));
    expect(events.change).toEqual([{ type: 'lep', max: 35 }]);
    button('Astralenergie entfernen').click();
    expect(events.remove).toEqual(['asp']);
  });

  it('refuses a maximum below 1', async () => {
    await render();
    button('Energien bearbeiten').click();
    fixture.detectChanges();
    const max = el().querySelector<HTMLInputElement>('input[aria-label="Lebensenergie Maximum"]')!;
    max.value = '0';
    max.dispatchEvent(new Event('change'));
    expect(events.change).toEqual([]);
  });

  it('offers to add the energies the character does not have', async () => {
    await render();
    button('Energien bearbeiten').click();
    fixture.detectChanges();
    button('Energie hinzufügen').click();
    fixture.detectChanges();
    const offered = Array.from(el().querySelectorAll('[role="menuitem"]')).map(b => b.textContent!.trim());
    expect(offered).toEqual(['Ausdauer']);
    (el().querySelector('[role="menuitem"]') as HTMLButtonElement).click();
    expect(events.add).toEqual(['aup']);
  });

  it('has no edit mode for someone who may not edit the bars', async () => {
    await render(false);
    expect(button('Energien bearbeiten')).toBeUndefined();
  });

  // docs/design/components/EnergyBar: te-tbars side by side, wrapping, each
  // bar at least 260 px; te-tbars--stack in the panel and on cards.
  it('lays the bars out side by side, wrapping, or stacked', async () => {
    await render();
    const strip = el().querySelector('.ui-strip') as HTMLElement;
    expect(strip.classList).toContain('te-tbars');
    expect(getComputedStyle(strip).flexWrap).toBe('wrap');
    expect(getComputedStyle(el().querySelector('ui-energy-bar')!).flexBasis).toBe('260px');
    fixture.componentRef.setInput('layout', 'stack');
    fixture.detectChanges();
    expect(strip.classList).toContain('te-tbars--stack');
    expect(getComputedStyle(strip).flexDirection).toBe('column');
  });
});
