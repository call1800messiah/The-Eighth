import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';

import { CapabilityListComponent } from './capability-list.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { DiceRollerService } from '../../../dice/services/dice-roller.service';

describe('CapabilityListComponent', () => {
  let component: CapabilityListComponent;
  let fixture: ComponentFixture<CapabilityListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [CapabilityListComponent],
      providers: createComponentTestProviders(),
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(CapabilityListComponent);
    component = fixture.componentInstance;
    component.person = {
      id: 'p1',
      name: 'Test',
      skills: [],
      advantages: [],
      disadvantages: [],
      feats: [],
      spells: [],
      liturgies: [],
      cantrips: [],
    } as any;
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('asks for the modifier in the house rule and passes it on as given (+ is easier)', () => {
    component.person = { ...component.person, attributes: [
      { type: 'kl', current: 15, max: 15 }, { type: 'ff', current: 14, max: 14 },
    ] } as any;
    const prompt = spyOn(window, 'prompt').and.returnValue('3');
    const roll = jasmine.createSpy('rollSkillCheck');
    Object.assign(TestBed.inject(DiceRollerService), { rollSkillCheck: roll });
    component.rollCapability({ id: 's1', name: 'Mechanik', value: 23, attributeOne: 'kl', attributeTwo: 'kl', attributeThree: 'ff' });
    expect(prompt).toHaveBeenCalledWith('Modifikator eingeben (+ erleichtert)', '0');
    expect(roll).toHaveBeenCalledWith(15, 15, 14, 23, 3, 'Mechanik');
  });
});
