import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

import { DamageRequestsComponent } from './damage-requests.component';
import { DamageRequestService } from '../../services/damage-request.service';
import { AuthService } from '../../../core/services/auth.service';

describe('DamageRequestsComponent', () => {
  let fixture: ComponentFixture<DamageRequestsComponent>;
  let user$: BehaviorSubject<any>;
  let pending$: BehaviorSubject<any[]>;
  let service: any;

  const lep = [{ type: 'lep', current: 10, max: 10 }];
  const combatants: any[] = [
    { id: 'c1', active: true, attributes: [], name: 'Held' },
    { id: 'c2', active: true, attributes: lep, name: 'Ork', stats: { rs: 3 } },
    { id: 'c3', active: true, attributes: [], name: 'Geist' },
  ];
  const roll = (id: string, extra: any = {}) => ({
    id, name: 'Dreizack', expression: '1W6+7', total: 12, modifier: 0,
    combatantId: 'c1', targetCombatantId: 'c2', damageStatus: 'pending', damageApplied: null, ...extra,
  });
  const rows = () => Array.from(fixture.nativeElement.querySelectorAll('.damage-request')) as HTMLElement[];
  const button = (row: HTMLElement, label: string) =>
    Array.from(row.querySelectorAll('button')).find(b => b.getAttribute('aria-label') === label) as HTMLButtonElement | undefined;

  beforeEach(async () => {
    user$ = new BehaviorSubject<any>({ id: 'u', isGM: true });
    pending$ = new BehaviorSubject<any[]>([roll('r1'), roll('r2', { total: 5 })]);
    service = {
      watchPending: jasmine.createSpy('watchPending').and.returnValue(pending$),
      apply: jasmine.createSpy('apply').and.resolveTo(null),
      reject: jasmine.createSpy('reject').and.resolveTo(true),
    };
    await TestBed.configureTestingModule({
      declarations: [DamageRequestsComponent],
      imports: [FormsModule],
      providers: [
        { provide: DamageRequestService, useValue: service },
        { provide: AuthService, useValue: { user$ } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    }).compileComponents();
    fixture = TestBed.createComponent(DamageRequestsComponent);
    fixture.componentInstance.combatants = combatants;
    fixture.detectChanges();
  });

  it('renders one row per pending request, oldest first', () => {
    expect(rows().length).toBe(2);
    expect(rows()[0].textContent).toContain('Held → Ork: 12 TP (1W6+7) RS 3');
    expect(rows()[1].textContent).toContain('5 TP');
  });

  it('prefills SP with total minus armor', () => {
    const input = rows()[0].querySelector('input') as HTMLInputElement;
    expect(input.value).toBe('9');
  });

  it('confirms the edited SP', async () => {
    const input = rows()[0].querySelector('input') as HTMLInputElement;
    input.value = '15';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    button(rows()[0], 'Bestätigen')!.click();
    await fixture.whenStable();
    expect(service.apply).toHaveBeenCalledOnceWith('r1', 15);
  });

  it('disables Bestätigen for an invalid SP value', () => {
    const input = rows()[0].querySelector('input') as HTMLInputElement;
    input.value = '-2';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(button(rows()[0], 'Bestätigen')!.disabled).toBeTrue();
  });

  it('rejects a request', async () => {
    button(rows()[1], 'Ablehnen')!.click();
    await fixture.whenStable();
    expect(service.reject).toHaveBeenCalledOnceWith('r2');
  });

  it('shows an apply error on the row', async () => {
    service.apply.and.resolveTo('Already handled');
    button(rows()[0], 'Bestätigen')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(rows()[0].textContent).toContain('Already handled');
    expect(rows()[1].textContent).not.toContain('Already handled');
  });

  it('ignores a second click while a request is being applied', async () => {
    let finish!: (v: string | null) => void;
    service.apply.and.returnValue(new Promise(r => finish = r));
    const confirm = button(rows()[0], 'Bestätigen')!;
    confirm.click();
    confirm.click();
    expect(service.apply).toHaveBeenCalledTimes(1);
    finish(null);
    await fixture.whenStable();
  });

  it('shows "Bereits bearbeitet." when reject changed nothing', async () => {
    service.reject.and.resolveTo(false);
    button(rows()[0], 'Ablehnen')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(rows()[0].textContent).toContain('Bereits bearbeitet.');
  });

  it('keeps a row busy after a successful apply or reject', async () => {
    button(rows()[0], 'Bestätigen')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    button(rows()[0], 'Bestätigen')!.click();
    expect(service.apply).toHaveBeenCalledTimes(1);
    expect(button(rows()[0], 'Ablehnen')!.disabled).toBeTrue();

    button(rows()[1], 'Ablehnen')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    button(rows()[1], 'Ablehnen')!.click();
    expect(service.reject).toHaveBeenCalledTimes(1);
  });

  it('offers only Ablehnen without a target', () => {
    pending$.next([roll('r3', { targetCombatantId: null })]);
    fixture.detectChanges();
    expect(rows()[0].textContent).toContain('Ziel nicht mehr im Kampf');
    expect(button(rows()[0], 'Bestätigen')).toBeUndefined();
    expect(button(rows()[0], 'Ablehnen')).toBeDefined();
  });

  it('treats a target without LE or outside the list as gone', () => {
    pending$.next([roll('r4', { targetCombatantId: 'c3' }), roll('r5', { targetCombatantId: 'zz' })]);
    fixture.detectChanges();
    expect(rows().every(r => r.textContent!.includes('Ziel nicht mehr im Kampf'))).toBeTrue();
    expect(rows().every(r => !button(r, 'Bestätigen'))).toBeTrue();
  });

  it('falls back to Unbekannt for an unknown roller', () => {
    pending$.next([roll('r6', { combatantId: 'zz' })]);
    fixture.detectChanges();
    expect(rows()[0].textContent).toContain('Unbekannt → Ork');
  });

  it('renders nothing for a player', () => {
    user$.next({ id: 'u', isGM: false });
    fixture.detectChanges();
    expect(rows().length).toBe(0);
    expect(fixture.nativeElement.textContent.trim()).toBe('');
  });
});
