import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { StatBlockComponent } from './stat-block.component';
import { dsa4 } from '../../../../../libs/stat-blocks/testing/dsa4';

describe('StatBlockComponent', () => {
  let fixture: ComponentFixture<StatBlockComponent>;
  let element: HTMLElement;

  const stats = {
    ini: '16+1W6',
    lep: 30,
    attacks: [
      { id: 'biss', name: 'Biss', kind: 'nah', at: 12, tp: '1W6+2' },
      { id: 'dampf', name: 'Dampfstrahl', kind: 'fern', at: 14, tp: '2W6' },
    ],
    feats: [{ name: 'Wuchtschlag' }, { name: 'Finte' }],
    special: 'Zieht Opfer unter Wasser.',
    gw: 14,
    source: 'UdS 146',
  };

  function render(differs: string[] = []) {
    TestBed.configureTestingModule({
      declarations: [StatBlockComponent],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(StatBlockComponent);
    fixture.componentRef.setInput('schema', dsa4);
    fixture.componentRef.setInput('stats', stats);
    fixture.componentRef.setInput('differs', differs);
    fixture.detectChanges();
    element = fixture.nativeElement;
  }

  const texts = (selector: string) => Array.from(element.querySelectorAll(selector)).map((el) => el.textContent.trim());

  it('shows the short values with their labels', () => {
    render();
    expect(texts('.value dt')).toEqual(['INI', 'LE']);
    expect(texts('.value dd')).toEqual(['16+1W6', '30']);
  });

  it('shows attacks as a table with only the filled columns', () => {
    render();
    expect(texts('th')).toEqual(['Name', 'Art', 'AT', 'TP']);
    expect(texts('tbody tr').length).toBe(2);
  });

  it('lists rule references by name and lists unknown keys under Sonstiges', () => {
    render();
    expect(element.textContent).toContain('Wuchtschlag, Finte');
    expect(texts('.other dt')).toEqual(['gw']);
  });

  it('highlights what a variant changes', () => {
    render(['lep', 'attacks[biss].at', 'attacks[dampf]']);
    expect(texts('.value.differs dt')).toEqual(['LE']);
    expect(texts('td.differs')).toEqual(['12']);
    expect(element.querySelectorAll('tr.differs').length).toBe(1);
  });

  it('names the base value of what a variant changes', () => {
    render(['lep', 'attacks[biss].at']);
    fixture.componentRef.setInput('baseStats', { ...stats, lep: 25, attacks: [{ ...stats.attacks[0], at: 10 }, stats.attacks[1]] });
    fixture.detectChanges();
    expect(element.querySelector('.value.differs')!.getAttribute('title')).toBe('Basiswert: 25');
    expect(element.querySelector('td.differs')!.getAttribute('title')).toBe('Basiswert: 10');
  });

  it('shows the source as a footer line, not among the values', () => {
    render(['source']);
    expect(texts('.value dt')).not.toContain('Quelle');
    expect(texts('.source.differs')).toEqual(['Quelle: UdS 146']);
  });

  it('shows removed inherited scalars, attacks and individual attack values', () => {
    render();
    fixture.componentRef.setInput('baseStats', {
      lep: 30,
      attacks: [{ id: 'biss', name: 'Biss', pa: 8 }, stats.attacks[1]],
    });
    fixture.componentRef.setInput('stats', { attacks: [stats.attacks[0]] });
    fixture.detectChanges();
    expect(texts('.removed dt')).toEqual(['LE', 'Angriffe › Biss › PA', 'Angriffe › Dampfstrahl']);
    expect(texts('.removed dd')).toEqual(['30', '8', 'Art: fern · AT: 14 · TP: 2W6']);
    expect(texts('tbody tr')).toHaveSize(1);
  });

  it('shows unknown attack fields with their owning attack', () => {
    render();
    fixture.componentRef.setInput('stats', {
      attacks: [{ ...stats.attacks[0], reach: 'lang' }, { ...stats.attacks[1], reach: 'kurz' }],
    });
    fixture.detectChanges();
    expect(texts('.other dt')).toEqual(['Angriffe › Biss › reach', 'Angriffe › Dampfstrahl › reach']);
    expect(texts('.other dd')).toEqual(['lang', 'kurz']);
  });

  it('says so when there are no values yet', () => {
    TestBed.configureTestingModule({ declarations: [StatBlockComponent], schemas: [NO_ERRORS_SCHEMA] });
    fixture = TestBed.createComponent(StatBlockComponent);
    fixture.componentRef.setInput('schema', dsa4);
    fixture.componentRef.setInput('stats', {});
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.empty')?.textContent).toContain('Noch keine Werte');
  });
});
