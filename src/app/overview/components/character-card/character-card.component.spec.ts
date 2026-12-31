import { Component, input, NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ToastService } from '../../../core/services/toast.service';
import { PeopleService } from '../../../people/services/people.service';
import { CharacterCardComponent } from './character-card.component';

// `attributes` is a read-only property of every element, so a bare tag cannot take it.
@Component({ selector: 'ui-energy-strip', template: '' })
class EnergyStripStubComponent {
  readonly layout = input();
  readonly attributes = input();
  readonly canChange = input();
}

describe('CharacterCardComponent', () => {
  let changeAttribute: jasmine.Spy;
  let toast: jasmine.Spy;

  function show(player: string | null) {
    changeAttribute = jasmine.createSpy('changeAttribute').and.resolveTo(true);
    toast = jasmine.createSpy('show');
    TestBed.configureTestingModule({
      declarations: [CharacterCardComponent],
      imports: [EnergyStripStubComponent],
      providers: [
        { provide: PeopleService, useValue: { changeAttribute } },
        { provide: ToastService, useValue: { show: toast } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const fixture = TestBed.createComponent(CharacterCardComponent);
    fixture.componentRef.setInput('person', { id: 'k', name: 'Katun', profession: 'Alchemist', title: 'Ratsmitglied' });
    fixture.componentRef.setInput('player', player);
    fixture.detectChanges();
    return fixture;
  }

  it('links a player to Werte and Kampf, and shows a GM whose character it is', () => {
    const own = show(null).nativeElement as HTMLElement;
    expect(own.querySelectorAll('.links a').length).toBe(2);
    expect(own.querySelector('.player')).toBeNull();
    TestBed.resetTestingModule();
    const group = show('Renon').nativeElement as HTMLElement;
    expect(group.querySelector('.links')).toBeNull();
    expect(group.querySelector('.player')!.textContent).toBe('Renon');
    expect(group.classList).toContain('small');
  });

  it('saves only what changed, and says when that failed', async () => {
    const { componentInstance } = show(null);
    await componentInstance.change({ type: 'lep', current: 12 });
    expect(changeAttribute).toHaveBeenCalledOnceWith('k', 'lep', { current: 12 });
    expect(toast).not.toHaveBeenCalled();
    changeAttribute.and.resolveTo(false);
    await componentInstance.change({ type: 'lep', current: 11 });
    expect(toast).toHaveBeenCalledTimes(1);
  });
});
