import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { BehaviorSubject, of } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { PanelService } from '../../../core/services/panel.service';
import { UserService } from '../../../core/services/user.service';
import { ToastService } from '../../../core/services/toast.service';
import { RulesService } from '../../../rules/services/rules.service';
import { AttackRollService } from '../../services/attack-roll.service';
import { CombatService } from '../../services/combat.service';
import { EditCombatantStatsComponent } from '../edit-combatant-stats/edit-combatant-stats.component';
import { CombatantComponent } from './combatant.component';
import { withViewport } from '../../../testing/viewport';

describe('CombatantComponent', () => {
  let fixture: ComponentFixture<CombatantComponent>;
  let user$: BehaviorSubject<any>;
  let combat: any;
  let rolls: any;
  let toast: any;
  let panelMock: any;
  const gm = { id: 'gm', isGM: true };
  const player = { id: 'p', isGM: false };
  const lep = [{ type: 'lep', current: 7, max: 30 }];
  const query = (selector: string) => fixture.nativeElement.querySelector(selector);

  function render(combatant: any, user: any) {
    user$.next(user);
    fixture.componentRef.setInput('combatant', { id: 'c1', active: true, initiative: 11, attributes: lep, states: null, ...combatant });
    fixture.detectChanges();
  }
  const enemy = { name: 'Ork Hauptmann', enemyId: 'e1', stats: { attacks: [{ id: 'a', name: 'Dreizack', at: 10, tp: '1W6+4' }] } };

  beforeEach(() => {
    user$ = new BehaviorSubject<any>(null);
    combat = jasmine.createSpyObj('CombatService',
      ['changeEnergy', 'setInitiative', 'store', 'addState', 'removeState', 'removeCombatant']);
    Object.values(combat).forEach((spy: any) => spy.and.resolveTo(true));
    rolls = { busy: signal(false), check: jasmine.createSpy('check'), damage: jasmine.createSpy('damage').and.resolveTo(true), state: () => ({ check: null, damage: null }) };
    toast = { show: jasmine.createSpy('show') };
    panelMock = { openForm: jasmine.createSpy('openForm') };
    TestBed.configureTestingModule({
      imports: [CombatantComponent],
      providers: [
        { provide: AuthService, useValue: { user$ } },
        { provide: CombatService, useValue: combat },
        { provide: AttackRollService, useValue: rolls },
        { provide: ToastService, useValue: toast },
        { provide: RulesService, useValue: { getRulesConfig: async () => ({ allowedAttributes: [{ shortCode: 'lep', name: 'LE', displayStyle: 'bar', order: 1 }] }) } },
        { provide: PanelService, useValue: panelMock },
        { provide: UserService, useValue: { getUsers: () => of([]) } },
      ],
    });
    fixture = TestBed.createComponent(CombatantComponent);
  });

  it('shows players an enemy as a rough state with initials, no numbers and no attacks', () => {
    render(enemy, player);
    expect(query('.te-health').textContent).toContain('kritisch');
    expect(query('ui-energy-strip')).toBeNull();
    expect(query('ui-value-button')).toBeNull();
    expect(query('.initials').textContent.trim()).toBe('OH');
    expect(query('.menu')).toBeNull();
  });

  it('shows everybody the energies of a player character', () => {
    render({ person: { id: 'x', name: 'Tau', pc: true, owner: 'other' } }, player);
    expect(query('ui-energy-strip')).not.toBeNull();
    expect(query('.te-health')).toBeNull();
  });

  it('follows a GM role that arrives late', () => {
    render(enemy, { id: 'gm' });
    expect(query('.menu')).toBeNull();
    user$.next(gm);
    fixture.detectChanges();
    expect(query('.menu')).not.toBeNull();
    expect(query('ui-energy-strip')).not.toBeNull();
  });

  it('changes initiative and Kampfunfähig in place', async () => {
    render(enemy, gm);
    query('button.initiative').click();
    fixture.detectChanges();
    query('form.edit input[type="number"]').value = '15';
    query('form.edit input[type="checkbox"]').checked = true;
    query('form.edit').dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(combat.setInitiative).toHaveBeenCalledWith('c1', 15, false);
    expect(query('form.edit')).toBeNull();
  });

  it('focuses the initiative with its value selected, and Enter saves the form', async () => {
    document.body.append(fixture.nativeElement);
    render(enemy, gm);
    query('button.initiative').click();
    fixture.detectChanges();
    await fixture.whenStable();
    const input: HTMLInputElement = query('form.edit input[type="number"]');
    expect(document.activeElement).toBe(input);
    // Enter submits a form only through its submit button (implicit submission).
    expect(query('form.edit button[type="submit"]')).not.toBeNull();
    input.value = '18';
    (query('form.edit') as HTMLFormElement).requestSubmit();
    await fixture.whenStable();
    expect(combat.setInitiative).toHaveBeenCalledWith('c1', 18, true);
    fixture.nativeElement.remove();
  });

  it('lists states with their sum, and treats the levels of a wound as one', async () => {
    const at = (name: string, value: number) => ({ name, modifiers: [{ target: 'AT', value }] });
    const states = [at('Armwunde Links 1', -2), at('Armwunde Links 2', -2), at('Liegend', -3)];
    fixture.componentRef.setInput('allStates', [...states, at('Armwunde Links 3', -2)]);
    combat.addState.and.resolveTo(true);
    combat.removeState.and.resolveTo(true);
    render({ states }, gm);
    const lines = Array.from(fixture.nativeElement.querySelectorAll('.state') as NodeListOf<HTMLElement>)
      .map(line => `${line.querySelector('b')!.textContent} ${line.querySelector('span')!.textContent}`);
    expect(lines).toEqual(['Armwunde Links 2 AT −4', 'Liegend AT −3', 'Summe AT −7']);
    query('.state button').click();
    expect(combat.removeState.calls.allArgs()).toEqual([['c1', 'Armwunde Links 2'], ['c1', 'Armwunde Links 1']]);

    combat.removeState.calls.reset();
    await (fixture.componentInstance as any).addState('Armwunde Links 3');
    expect(combat.addState).toHaveBeenCalledOnceWith('c1', 'Armwunde Links 3');
    expect(combat.removeState.calls.allArgs()).toEqual([['c1', 'Armwunde Links 1'], ['c1', 'Armwunde Links 2']]);

    // Healing to a level that is already stored only drops the others.
    combat.addState.calls.reset();
    combat.removeState.calls.reset();
    await (fixture.componentInstance as any).addState('Armwunde Links 1');
    expect(combat.addState).not.toHaveBeenCalled();
    expect(combat.removeState.calls.allArgs()).toEqual([['c1', 'Armwunde Links 2']]);
  });

  for (const [width, phone] of [[390, true], [1200, false]] as const) {
    it(`${phone ? 'stacks a round portrait and state names' : 'keeps the portrait and state names beside'} at ${width}px`, () => {
      const at = (name: string, value: number) => ({ name, modifiers: [{ target: 'AT', value }] });
      const states = [at('Liegend', -3), at('Betäubt', -1)];
      fixture.componentRef.setInput('allStates', states);
      render({ ...enemy, states }, gm);
      withViewport(width, doc => {
        const card = fixture.nativeElement.cloneNode(true) as HTMLElement;
        doc.body.append(card);
        const rect = (element: Element) => element.getBoundingClientRect();
        const picture = card.querySelector('.picture')!;
        const body = card.querySelector('.body')!;
        expect(rect(body).top >= rect(picture).bottom).toBe(phone);
        expect(getComputedStyle(picture).borderRadius === '50%').toBe(phone);
        // The initiative stays at the card's top left, also above a round portrait.
        const badge = rect(card.querySelector('.initiative')!);
        const frame = rect(card.querySelector('.card')!);
        expect(badge.left - frame.left).toBeLessThan(12);
        expect(badge.top - frame.top).toBeLessThan(12);
        for (const line of Array.from(card.querySelectorAll('.state'))) {
          const name = rect(line.querySelector('b')!);
          const modifiers = rect(line.querySelector('span')!);
          expect(modifiers.top >= name.bottom).withContext(line.textContent!).toBe(phone);
        }
      });
    });
  }

  it('lets players change initiative and states of their own character only', async () => {
    const states = [{ name: 'Liegend', modifiers: [] }];
    fixture.componentRef.setInput('allStates', [...states, { name: 'Betäubt', modifiers: [] }]);
    render({ states, person: { id: 'x', name: 'Tau', pc: true, owner: 'other' } }, player);
    expect(query('button.initiative')).toBeNull();
    expect(query('.state button')).toBeNull();
    expect(query('.add-state')).toBeNull();

    render({ states, person: { id: 'x', name: 'Tau', pc: true, owner: 'p' } }, player);
    expect(query('.menu')).toBeNull();
    query('.state button').click();
    expect(combat.removeState).toHaveBeenCalledWith('c1', 'Liegend');
    query('.add-state').click();
    fixture.detectChanges();
    const select = query('.states select');
    select.value = 'Betäubt';
    select.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(combat.addState).toHaveBeenCalledWith('c1', 'Betäubt');

    query('button.initiative').click();
    fixture.detectChanges();
    query('form.edit input[type="number"]').value = '17';
    query('form.edit').dispatchEvent(new Event('submit', { cancelable: true }));
    await fixture.whenStable();
    expect(combat.setInitiative).toHaveBeenCalledWith('c1', 17, true);
  });

  it('takes a combatant out only after a confirmation', () => {
    render(enemy, gm);
    query('.menu-button').click();
    fixture.detectChanges();
    query('.te-menu__danger').click();
    fixture.detectChanges();
    expect(combat.removeCombatant).not.toHaveBeenCalled();
    query('.remove').click();
    expect(combat.removeCombatant).toHaveBeenCalledWith('c1');
  });

  it('opens the copied values from the menu', () => {
    render(enemy, gm);
    query('.menu-button').click();
    fixture.detectChanges();
    const button = Array.from(fixture.nativeElement.querySelectorAll('.te-menu button') as NodeListOf<HTMLElement>)
      .find(b => b.textContent!.includes('Werte bearbeiten'))!;
    button.click();
    expect(panelMock.openForm).toHaveBeenCalledWith('Werte: Ork Hauptmann', EditCombatantStatsComponent, jasmine.objectContaining({ id: 'c1' }));
  });

  it('says when a change could not be saved', async () => {
    combat.removeCombatant.and.resolveTo(false);
    render(enemy, gm);
    await (fixture.componentInstance as any).remove();
    await fixture.whenStable();
    expect(toast.show).toHaveBeenCalled();
  });

  it('opens the panel for a target once the GM rolled damage', async () => {
    render(enemy, gm);
    const opened = jasmine.createSpy('opened');
    fixture.componentInstance.opened.subscribe(opened);
    await (fixture.componentInstance as any).damage(enemy.stats.attacks[0]);
    expect(rolls.damage).toHaveBeenCalledWith({ key: 'c1', combatantId: 'c1' }, enemy.stats.attacks[0], 0);
    expect(opened).toHaveBeenCalled();
  });
});
