import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { HitLocationDieComponent } from './hit-location-die.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { DiceRollerService } from '../../services/dice-roller.service';
import { RulesService } from '../../../rules/services/rules.service';

describe('HitLocationDieComponent', () => {
  let component: HitLocationDieComponent;
  let fixture: ComponentFixture<HitLocationDieComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [HitLocationDieComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: RulesService, useValue: { getRulesConfig: () => Promise.resolve({ hitLocations: { 9: 'Bauch' } }) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(HitLocationDieComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('shows the rolled number and its zone', async () => {
    await fixture.whenStable();
    (TestBed.inject(DiceRollerService) as any).rollDice = () => [9];

    fixture.nativeElement.querySelector('.dice__die').click();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.dice__die').textContent.trim()).toBe('9');
    expect(fixture.nativeElement.querySelector('.dice__result').textContent.trim()).toBe('Bauch');
  });
});
