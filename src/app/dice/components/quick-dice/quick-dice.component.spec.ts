import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { QuickDiceComponent } from './quick-dice.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { DiceRollerService } from '../../services/dice-roller.service';

describe('QuickDiceComponent', () => {
  let component: QuickDiceComponent;
  let fixture: ComponentFixture<QuickDiceComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [QuickDiceComponent],
      providers: createComponentTestProviders(),
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(QuickDiceComponent);
    component = fixture.componentInstance;
    component.amount = 1;
    component.type = 6;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('renders one die per slot when several show the same number', () => {
    const warn = spyOn(console, 'warn');
    const several = TestBed.createComponent(QuickDiceComponent);
    several.componentInstance.amount = 3;
    several.componentInstance.type = 20;
    several.detectChanges();

    expect(several.nativeElement.querySelectorAll('.dice__die').length).toBe(3);
    const duplicateKeys = warn.calls.allArgs().filter(args => String(args[0]).includes('NG0955'));
    expect(duplicateKeys).toEqual([]);
  });

  it('rolls as many dice as the place tapped and adds them up', () => {
    const several = TestBed.createComponent(QuickDiceComponent);
    several.componentInstance.amount = 4;
    several.componentInstance.type = 6;
    several.detectChanges();
    const dice = TestBed.inject(DiceRollerService);
    (dice as any).rollDice = jasmine.createSpy('rollDice').and.returnValue([2, 6, 1]);

    several.nativeElement.querySelectorAll('.dice__die')[2].click();
    several.detectChanges();

    expect(dice.rollDice).toHaveBeenCalledWith(3, 6);
    const shown = Array.from(several.nativeElement.querySelectorAll('.dice__die') as NodeListOf<HTMLElement>).map(die => die.textContent.trim());
    expect(shown).toEqual(['2', '6', '1', '4']);
    expect(several.nativeElement.querySelector('.dice__result').textContent.trim()).toBe('= 9');
  });

  it('draws no dice without an amount', () => {
    const none = TestBed.createComponent(QuickDiceComponent);
    none.componentInstance.type = 6;
    none.detectChanges();
    expect(none.nativeElement.querySelectorAll('.dice__die').length).toBe(0);
  });
});
