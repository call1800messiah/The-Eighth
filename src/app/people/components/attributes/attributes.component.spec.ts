import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { of } from 'rxjs';

import { AttributesComponent } from './attributes.component';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { DiceRollerService } from '../../../dice/services/dice-roller.service';

describe('AttributesComponent', () => {
  let component: AttributesComponent;
  let fixture: ComponentFixture<AttributesComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      declarations: [AttributesComponent],
      providers: createComponentTestProviders(),
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();

    fixture = TestBed.createComponent(AttributesComponent);
    component = fixture.componentInstance;
    component.attributeValues$ = of([]);
    component.canEdit = false;
    component.personId = 'p1';
    fixture.detectChanges();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('asks for the modifier in the house rule and passes it on as given (+ is easier)', () => {
    const prompt = spyOn(window, 'prompt').and.returnValue('3');
    const roll = jasmine.createSpy('rollAttributeCheck');
    Object.assign(TestBed.inject(DiceRollerService), { rollAttributeCheck: roll });
    component.rollAttribute({ type: 'mu', current: 12, max: 12 }, 'Mut');
    expect(prompt).toHaveBeenCalledWith('Modifikator eingeben (+ erleichtert)', '0');
    expect(roll).toHaveBeenCalledWith(12, 3, 'Mut');
  });
});
