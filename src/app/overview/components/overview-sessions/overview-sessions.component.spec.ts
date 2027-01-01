import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RouterModule } from '@angular/router';

import { OverviewSessionsComponent } from './overview-sessions.component';

describe('OverviewSessionsComponent', () => {
  function show(): HTMLElement {
    TestBed.configureTestingModule({
      declarations: [OverviewSessionsComponent],
      imports: [RouterModule.forRoot([])],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const fixture = TestBed.createComponent(OverviewSessionsComponent);
    fixture.componentRef.setInput('sessions', [
      {
        kind: 'last',
        flow: { id: 'f1', date: new Date(2026, 11, 14), title: 'Der Sturm', items: [] },
        groups: [{ type: 'quest', label: 'Abenteuer', items: [{ type: 'quest', id: 'q1', name: 'Logbuch' }] }],
      },
      { kind: 'next', flow: { id: 'f2', date: new Date(2027, 0, 15), title: '', items: [] }, groups: [] },
    ]);
    fixture.detectChanges();
    return fixture.nativeElement;
  }

  const text = (element: Element) => element.textContent!.replace(/\s+/g, ' ').trim();

  it('shows label, date and title, linked to the session', () => {
    const head = show().querySelector('.session a.head')!;
    expect(text(head)).toContain('Letzte');
    expect(text(head)).toContain('14.12.2026');
    expect(text(head)).toContain('Der Sturm');
    expect(head.getAttribute('href')).toMatch(/\/flow\/f1$/);
  });

  it('leaves out the separator when a session has no title', () => {
    expect(text(show().querySelectorAll('.session a.head')[1])).toBe('Nächste · 15.1.2027');
  });

  it('lists the items of a group under its label', () => {
    const element = show();
    expect(text(element.querySelector('.group dt')!)).toBe('Abenteuer');
    expect(text(element.querySelector('.group dd a')!)).toBe('Logbuch');
  });
});
