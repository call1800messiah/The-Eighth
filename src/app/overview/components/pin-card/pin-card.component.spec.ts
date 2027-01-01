import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { PinCardComponent } from './pin-card.component';

describe('PinCardComponent', () => {
  const person = { id: 'm', name: 'Meral Tefalor', title: 'Hoher Konstruktmeister', profession: 'Magier', owner: 'gm', location: { name: 'Nequaria' } };

  function show(viewer: any) {
    TestBed.configureTestingModule({ declarations: [PinCardComponent], schemas: [NO_ERRORS_SCHEMA] });
    const fixture = TestBed.createComponent(PinCardComponent);
    fixture.componentRef.setInput('person', person);
    fixture.componentRef.setInput('viewer', viewer);
    fixture.detectChanges();
    return fixture;
  }

  it('shows title and whereabouts to who may know them, and unpins', () => {
    const fixture = show({ id: 'gm', isGM: true });
    expect(fixture.nativeElement.querySelector('a').textContent).toBe('Meral Tefalor');
    expect(fixture.nativeElement.querySelector('small').textContent).toBe('Hoher Konstruktmeister · Nequaria');
    const unpinned = jasmine.createSpy();
    fixture.componentInstance.unpin.subscribe(unpinned);
    fixture.nativeElement.querySelector('button').click();
    expect(unpinned).toHaveBeenCalledTimes(1);
  });

  it('hides full name, title and whereabouts from others', () => {
    const element = show({ id: 'p', isGM: false }).nativeElement as HTMLElement;
    expect(element.querySelector('a')!.textContent).toBe('Meral');
    expect(element.querySelector('small')!.textContent).toBe('Magier');
    expect(element.innerHTML).not.toContain('Tefalor');
  });
});
