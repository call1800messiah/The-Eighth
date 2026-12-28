import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { FlowItemComponent } from './flow-item.component';
import { AuthService } from '../../../core/services/auth.service';

describe('FlowItemComponent', () => {
  let fixture: ComponentFixture<FlowItemComponent>;
  let element: HTMLElement;
  let user$: BehaviorSubject<any>;
  const person = (entity: any, extra = {}): any => ({ id: 'i1', type: 'person', personId: 'p1', order: 0, entity, ...extra });

  function render(item: any, inputs: Record<string, unknown> = {}) {
    fixture = TestBed.createComponent(FlowItemComponent);
    element = fixture.nativeElement;
    fixture.componentRef.setInput('item', item);
    for (const [key, value] of Object.entries(inputs)) fixture.componentRef.setInput(key, value);
    fixture.detectChanges();
  }

  beforeEach(() => {
    user$ = new BehaviorSubject<any>({ id: 'gm', isGM: true });
    TestBed.configureTestingModule({
      declarations: [FlowItemComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [{ provide: AuthService, useValue: { user$ } }],
    });
  });

  it('shows type and name, and its entry once open', () => {
    render(person({ id: 'p1', name: 'Alrik' }));
    expect(element.classList).toContain('type-person');
    expect(element.querySelector('.badge')!.textContent).toBe('Person');
    expect(element.querySelector('.name')!.textContent).toBe('Alrik');
    expect(element.querySelector('.toggle')!.getAttribute('aria-expanded')).toBe('false');
    expect(element.querySelector('ui-entity-view')).toBeNull();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();
    expect(element.querySelector('.toggle')!.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('ui-entity-view')).not.toBeNull();
  });

  it('starts every title at the same place, whatever the type is called', () => {
    const lefts = ['person', 'place', 'quest', 'note'].map((type) => {
      render({ id: 'i1', type, order: 0, entity: { id: 'e1', name: 'Alrik', title: 'Alrik' } });
      element.style.width = '900px';
      return element.querySelector('.name')!.getBoundingClientRect().left - element.getBoundingClientRect().left;
    });
    expect(lefts[0]).toBeGreaterThan(0);
    expect(new Set(lefts).size).toBe(1);
  });

  it('reports a click on its header and on ×', () => {
    render(person({ id: 'p1', name: 'Alrik' }));
    const toggled = jasmine.createSpy('toggled');
    const remove = jasmine.createSpy('remove');
    fixture.componentInstance.toggled.subscribe(toggled);
    fixture.componentInstance.remove.subscribe(remove);
    element.querySelector<HTMLElement>('.toggle')!.click();
    element.querySelector<HTMLElement>('.te-icon')!.click();
    expect(toggled).toHaveBeenCalledTimes(1);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('keeps an entry that is gone removable, and tells it from one that is loading', () => {
    render(person(null), { open: true });
    expect(element.querySelector('.name')!.textContent).toBe('Unbekanntes Element');
    expect(element.querySelector('.toggle')).toBeNull();
    expect(element.querySelector('ui-entity-view')).toBeNull();
    expect(element.querySelector('.te-icon')).not.toBeNull();
    render(person(null, { pending: true }));
    expect(element.querySelector('.name')!.textContent).toBe('Lädt …');
  });

  it('gives players no way to change the flow and only the names they may see', () => {
    user$.next({ id: 'player', isGM: false });
    render(person({ id: 'p1', name: 'Alrik von Gareth', owner: 'gm' }));
    expect(element.querySelector('.te-icon')).toBeNull();
    expect(element.querySelector('.name')!.textContent).toBe('Alrik');
  });
});
