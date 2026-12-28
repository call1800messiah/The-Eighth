import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject } from 'rxjs';

import { AuthService } from '../../../core/services/auth.service';
import { InitiativeOrderComponent } from './initiative-order.component';

describe('InitiativeOrderComponent', () => {
  let fixture: ComponentFixture<InitiativeOrderComponent>;
  let user$: BehaviorSubject<any>;
  const lep = [{ type: 'lep', current: 7, max: 30 }];
  const entries = () => Array.from(fixture.nativeElement.querySelectorAll('.entry')) as HTMLElement[];

  beforeEach(() => {
    user$ = new BehaviorSubject<any>({ id: 'p1', isGM: false });
    TestBed.configureTestingModule({ imports: [InitiativeOrderComponent], providers: [{ provide: AuthService, useValue: { user$ } }] });
    fixture = TestBed.createComponent(InitiativeOrderComponent);
    fixture.componentRef.setInput('activeId', 'ork');
    fixture.componentRef.setInput('combatants', [
      { id: 'tau', active: true, hasActed: true, initiative: 15, attributes: lep, person: { id: 'p', name: 'Tau', pc: true, owner: 'p1' } },
      { id: 'ork', name: 'Ork', enemyId: 'e', active: true, initiative: 12, attributes: lep },
      { id: 'gob', name: 'Goblin', active: false, initiative: 10, attributes: lep },
    ]);
    fixture.detectChanges();
  });

  it('marks the turn, who has acted and the viewer\'s own character', () => {
    expect(entries()[0].querySelector('.te-ini__acted')).not.toBeNull();
    expect(entries()[0].textContent).toContain('Du');
    expect(entries()[1].getAttribute('aria-current')).toBe('step');
  });

  it('shows players an enemy\'s rough state, never its numbers', () => {
    expect(entries()[1].querySelector('.te-health')!.textContent).toContain('kritisch');
    expect(entries()[1].innerHTML).not.toContain('7 / 30');
    expect(entries()[2].textContent).toContain('kampfunfähig');
    user$.next({ id: 'gm', isGM: true });
    fixture.detectChanges();
    expect(entries()[1].innerHTML).toContain('7 / 30');
  });

  it('opens the combatant', () => {
    const opened: string[] = [];
    fixture.componentInstance.opened.subscribe(c => opened.push(c.id));
    entries()[1].click();
    expect(opened).toEqual(['ork']);
  });
});
