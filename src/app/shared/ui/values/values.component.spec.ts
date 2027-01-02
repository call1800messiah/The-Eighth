import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, NEVER, throwError } from 'rxjs';

import { UiValuesComponent } from './values.component';
import { RulesService } from '../../../rules/services/rules.service';
import { PinnedRulesService } from '../../services/pinned-rules.service';
import { CheckRollService } from '../../services/check-roll.service';
import { ToastService } from '../../../core/services/toast.service';
import type { Person } from '../../../people/models/person';

describe('UiValuesComponent', () => {
  let fixture: ComponentFixture<UiValuesComponent>;
  let pins$: BehaviorSubject<ReadonlySet<string>>;
  let pins: { watch: jasmine.Spy; toggle: jasmine.Spy };
  let rolls: { rollAttribute: jasmine.Spy; rollSkill: jasmine.Spy };
  let toast: { show: jasmine.Spy };
  const el = () => fixture.nativeElement as HTMLElement;
  const button = (label: string) => el().querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`);
  const settle = () => new Promise(resolve => setTimeout(resolve));

  const allowedAttributes = [
    { shortCode: 'mu', name: 'Mut', displayStyle: 'number', order: 1, rollType: 'attribute', group: 'main' },
    { shortCode: 'kl', name: 'Klugheit', displayStyle: 'number', order: 2, rollType: 'attribute', group: 'main' },
    { shortCode: 'ff', name: 'Fingerfertigkeit', displayStyle: 'number', order: 5, rollType: 'attribute', group: 'main' },
    { shortCode: 'mr', name: 'Magieresistenz', displayStyle: 'number', order: 15, rollType: 'attribute' },
    { shortCode: 'gs', name: 'Geschwindigkeit', displayStyle: 'number', order: 9 },
    { shortCode: 'lep', name: 'Lebensenergie', displayStyle: 'bar', order: 10 },
  ];

  const person = {
    id: 'katun',
    name: 'Katun',
    attributes: [
      { type: 'mu', current: 12, max: 12 }, { type: 'kl', current: 15, max: 15 }, { type: 'ff', current: 15, max: 15 },
      { type: 'mr', current: 6, max: 6 }, { type: 'gs', current: 8, max: 8 }, { type: 'lep', current: 16, max: 29 },
    ],
    advantages: [{ id: 'a1', name: 'Gebildet', level: '5' }],
    disadvantages: [],
    feats: [{ id: 'f1', name: 'Ausweichen', level: '2', category: 'Kampf' }],
    skills: [
      { id: 's1', name: 'Mechanik', value: 23, attributeOne: 'KL', attributeTwo: 'KL', attributeThree: 'FF', category: 'Wissenstalente' },
      { id: 's2', name: 'Körperbeherrschung', value: 12, attributeOne: 'MU', attributeTwo: 'KL', attributeThree: 'FF', category: 'Körperliche Talente' },
      { id: 's3', name: 'Dolche', value: 2, encumbrance: 'BE-1', category: 'Kampftechniken' },
    ],
    spells: [{ id: 'z1', name: 'Balsam', value: 7, attributeOne: 'KL', attributeTwo: 'KL', attributeThree: 'FF', category: 'Heilung' }],
    liturgys: [],
    cantrips: [],
  } as unknown as Person;

  beforeEach(async () => {
    pins$ = new BehaviorSubject<ReadonlySet<string>>(new Set(['s1']));
    pins = { watch: jasmine.createSpy('watch').and.returnValue(pins$), toggle: jasmine.createSpy('toggle').and.resolveTo(true) };
    rolls = { rollAttribute: jasmine.createSpy('rollAttribute'), rollSkill: jasmine.createSpy('rollSkill') };
    toast = { show: jasmine.createSpy('show') };
    TestBed.configureTestingModule({
      providers: [
        { provide: RulesService, useValue: { getRulesConfig: () => Promise.resolve({ edition: 4, allowedAttributes }) } },
        { provide: PinnedRulesService, useValue: pins },
        { provide: CheckRollService, useValue: rolls },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(UiValuesComponent);
    fixture.componentRef.setInput('person', person);
    fixture.detectChanges();
    await settle();
    fixture.detectChanges();
  });

  const groupNames = (title: string) => {
    const group = Array.from(el().querySelectorAll('.ui-values__group'))
      .find(g => g.querySelector('.ui-values__group-title')!.textContent!.includes(title));
    return group ? Array.from(group.querySelectorAll('.te-rule__name')).map(n => n.textContent!.trim().split(' ')[0]) : null;
  };

  it('shows the main attributes as tiles, rollable others small, the rest plain, no energies', () => {
    const tiles = Array.from(el().querySelectorAll('.ui-values__tiles .ui-value__caption')).map(c => c.textContent);
    expect(tiles).toEqual(['MU', 'KL', 'FF']);
    expect(button('Magieresistenz würfeln, Wert 6')).not.toBeNull();
    expect(button('Geschwindigkeit würfeln, Wert 8')).toBeNull();
    expect(el().querySelector('.ui-values__plain')!.textContent).toContain('GS');
    expect(el().textContent).not.toContain('Lebensenergie');
  });

  it('rolls an attribute with its current value', () => {
    button('Mut würfeln, Wert 12')!.click();
    expect(rolls.rollAttribute).toHaveBeenCalledWith('Mut', 12);
  });

  it('rolls a talent against the current values of its attributes', () => {
    el().querySelector<HTMLButtonElement>('.ui-values__talents button[aria-label="Körperbeherrschung würfeln, Wert 12"]')!.click();
    expect(rolls.rollSkill).toHaveBeenCalledWith('Körperbeherrschung', [12, 15, 15], 12);
  });

  const names = (section: string) => Array.from(el().querySelectorAll(`.ui-values__${section} .te-rule__name`),
    node => node.textContent!.trim());

  it('sizes skill, spell and pinned columns from the available width on the same screen', () => {
    const lists = el().querySelectorAll('.ui-values__skills, .ui-values__spells, .ui-values__pinned .ui-values__columns');
    expect(lists.length).toBe(3);
    for (const [width, count] of [['340px', '1'], ['740px', '2'], ['1040px', '2'], ['1200px', 'auto']]) {
      el().style.width = width;
      lists.forEach(list => expect(getComputedStyle(list).columnCount).withContext(width).toBe(count));
    }
  });

  it('runs the line under a rule row on to its pencil when editable', () => {
    const line = (element: Element) => getComputedStyle(element).borderBottomWidth;
    const row = el().querySelector('.ui-values__rows li')!;
    expect(line(row.querySelector('.te-rule')!)).toBe('1px');
    fixture.componentRef.setInput('editable', true);
    fixture.detectChanges();
    const editable = el().querySelector('.ui-values__rows li')!;
    expect(editable.querySelector(':scope > .te-icon')).not.toBeNull();
    expect(line(editable)).toBe('1px');
    expect(line(editable.querySelector('.te-rule')!)).toBe('0px');
  });

  it('lists skills and spells alphabetically across categories in Werte and Held', () => {
    fixture.componentRef.setInput('person', { ...person, spells: [
      { ...person.spells![0], id: 'z2', name: 'Zorn', category: 'Angriff' },
      ...person.spells!,
    ] });
    for (const compact of [false, true]) {
      fixture.componentRef.setInput('compact', compact);
      fixture.detectChanges();
      expect(names('skills')).toEqual(['Dolche', 'Körperbeherrschung', 'Mechanik']);
      expect(names('spells')).toEqual(['Balsam', 'Zorn']);
      expect(el().textContent).not.toContain('Wissenstalente');
      expect(el().textContent).not.toContain('Heilung');
    }
  });

  it('shows pinned rules in Angeheftet and in the alphabetical list, counted once', () => {
    expect(groupNames('Angeheftet')).toEqual(['Mechanik']);
    expect(names('skills')).toContain('Mechanik');
    expect(el().querySelector('.ui-values__talents .te-label')!.textContent).toContain('Talente · 3');
  });

  it('pins at once and undoes it with a toast when the write fails', async () => {
    pins.toggle.and.resolveTo(false);
    const pin = el().querySelector<HTMLButtonElement>('.ui-values__skills button[aria-label="Körperbeherrschung anheften"]')!;
    pin.click();
    fixture.detectChanges();
    expect(groupNames('Angeheftet')).toEqual(['Mechanik', 'Körperbeherrschung']);
    expect(pins.toggle).toHaveBeenCalledWith('katun', 's2', true);
    await settle();
    fixture.detectChanges();
    expect(groupNames('Angeheftet')).toEqual(['Mechanik']);
    expect(toast.show).toHaveBeenCalledWith('Anheften hat nicht geklappt.');
  });

  it('filters every rule row by name, ignoring case and accents', () => {
    const filter = el().querySelector<HTMLInputElement>('input[type="search"]')!;
    filter.value = 'korper';
    filter.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(names('skills')).toEqual(['Körperbeherrschung']);
    expect(groupNames('Angeheftet')).toBeNull();
    expect(names('spells')).toEqual([]);
  });

  it('keeps skills without checks in the value column in both Werte and Held', () => {
    fixture.componentRef.setInput('person', { ...person, skills: [
      { id: 's4', name: 'Sprache: Aureliani', value: 0 },
      { id: 's5', name: 'Schrift: Kusliker Zeichen', value: 7 },
      { id: 's6', name: 'Andere Fertigkeit', value: 12 },
    ] });
    for (const compact of [false, true]) {
      fixture.componentRef.setInput('compact', compact);
      fixture.detectChanges();
      const skills = el().querySelector('.ui-values__skills')!;
      expect(Array.from(skills.querySelectorAll('.ui-rule__value'), v => v.textContent)).toEqual(['12', '7', '0']);
      expect(skills.querySelector('.te-value, .te-toggle, .te-rule__level')).toBeNull();
      expect(skills.querySelectorAll('.te-icon--info').length).toBe(3);
    }
  });

  it('shows a combat technique with its BE, not rollable', () => {
    expect(el().querySelector('.ui-values__talents')!.textContent).toContain('BE-1');
    expect(button('Dolche würfeln, Wert 2')).toBeNull();
  });

  it('leaves out empty sections', () => {
    expect(el().textContent).not.toContain('Nachteile');
    expect(el().textContent).not.toContain('Liturgien');
    expect(el().textContent).toContain('Vorteile');
    expect(el().textContent).toContain('Zauber');
  });

  it('asks the page to show a rule', () => {
    let shown: string | undefined;
    fixture.componentInstance.ruleInfo.subscribe(id => shown = id);
    button('Regel zu Gebildet')!.click();
    expect(shown).toBe('a1');
  });

  const pinButton = (name: string) => el().querySelector<HTMLButtonElement>(
    `.ui-values__skills button[aria-label="${name} anheften"]`)!;

  it('follows the stored pins once a write has settled', async () => {
    pinButton('Körperbeherrschung').click();
    await settle();
    pins$.next(new Set(['s1', 's2']));
    fixture.detectChanges();
    expect(groupNames('Angeheftet')).toEqual(['Mechanik', 'Körperbeherrschung']);
    // Unpinned elsewhere (another tab, the panel): this view follows.
    pins$.next(new Set(['s1']));
    fixture.detectChanges();
    expect(groupNames('Angeheftet')).toEqual(['Mechanik']);
  });

  it('sends one write per rule at a time', () => {
    pins.toggle.and.returnValue(new Promise(() => undefined));
    pinButton('Körperbeherrschung').click();
    fixture.detectChanges();
    pinButton('Körperbeherrschung').click();
    expect(pins.toggle).toHaveBeenCalledTimes(1);
  });

  it('shows no pins of the previous person while the next one loads', () => {
    pins.watch.and.returnValue(NEVER);
    fixture.componentRef.setInput('person', { ...person, id: 'other' });
    fixture.detectChanges();
    expect(groupNames('Angeheftet')).toBeNull();
  });

  it('still shows the values when the pins or the rules cannot be read', async () => {
    spyOn(console, 'error');
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: RulesService, useValue: { getRulesConfig: () => Promise.reject(new Error('offline')) } },
        { provide: PinnedRulesService, useValue: { watch: () => throwError(() => new Error('offline')), toggle: pins.toggle } },
        { provide: CheckRollService, useValue: rolls },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(UiValuesComponent);
    fixture.componentRef.setInput('person', person);
    fixture.detectChanges();
    await settle();
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(names('skills')).toContain('Mechanik');
  });

  it('keeps a write on the next person guarded when the one on the previous person ends', async () => {
    let finishA!: (ok: boolean) => void;
    pins.toggle.and.returnValues(new Promise<boolean>(resolve => finishA = resolve), new Promise<boolean>(() => undefined));
    pinButton('Körperbeherrschung').click();
    fixture.componentRef.setInput('person', { ...person, id: 'other' });
    fixture.detectChanges();
    pinButton('Körperbeherrschung').click();
    finishA(true);
    await settle();
    fixture.detectChanges();
    pinButton('Körperbeherrschung').click();
    expect(pins.toggle.calls.allArgs().map(args => args[0])).toEqual(['katun', 'other']);
  });

  it('uses the shared label style for group titles and attribute codes', () => {
    const titles = Array.from(el().querySelectorAll('.ui-values__group-title'));
    expect(titles.length).toBeGreaterThan(0);
    expect(titles.every(title => title.classList.contains('te-label'))).toBeTrue();
    expect(el().querySelector('.ui-values__plain .te-label')!.textContent).toBe('GS');
  });
});
