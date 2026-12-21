import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';

import { UiLastRollComponent } from './last-roll.component';
import { CheckResult, CheckRollService } from '../../services/check-roll.service';

describe('UiLastRollComponent', () => {
  function render(result: CheckResult | null) {
    TestBed.configureTestingModule({ providers: [{ provide: CheckRollService, useValue: { lastRoll: signal(result) } }] });
    const fixture = TestBed.createComponent(UiLastRollComponent);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('shows the last roll with its modifier, dice and outcome', () => {
    const el = render({ name: 'Mechanik', modifier: 3, dice: [4, 12, 9], success: true,
      title: 'Mechanik +3', outcome: 'Gelungen, 14 TaP* übrig', text: 'Mechanik +3 · 4 · 12 · 9 · Gelungen, 14 TaP* übrig' });
    expect(el.querySelector('.ui-last__name')!.textContent).toContain('Mechanik +3');
    expect(el.querySelector('.ui-last__dice')!.textContent).toBe('4 · 12 · 9');
    const outcome = el.querySelector('.ui-last__outcome')!;
    expect(outcome.textContent).toBe('Gelungen, 14 TaP* übrig');
    expect(outcome.classList).toContain('ui-last__outcome--success');
  });

  it('shows nothing before the first roll', () => {
    expect(render(null).querySelector('.ui-last')).toBeNull();
  });
});
