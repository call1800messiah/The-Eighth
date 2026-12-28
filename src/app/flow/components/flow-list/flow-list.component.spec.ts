import { NO_ERRORS_SCHEMA, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { registerLocaleData } from '@angular/common';
import localeDe from '@angular/common/locales/de';
import { Router } from '@angular/router';
import { BehaviorSubject, of } from 'rxjs';

import { FlowListComponent } from './flow-list.component';
import { FlowService } from '../../services/flow.service';
import { AuthService } from '../../../core/services/auth.service';
import { LiveSessionService } from '../../../core/services/live-session.service';
import { MentionService } from '../../../core/services/mention.service';
import { ToastService } from '../../../core/services/toast.service';
import { StoryBeatService } from '../../../story-beats/services/story-beat.service';

registerLocaleData(localeDe, 'de');

describe('FlowListComponent', () => {
  let fixture: ComponentFixture<FlowListComponent>;
  let element: HTMLElement;
  let user$: BehaviorSubject<any>;
  let live: ReturnType<typeof signal<any>>;
  let beats: { startSession: jasmine.Spy };
  let router: { navigate: jasmine.Spy };
  let toast: { show: jasmine.Spy };
  const item = (type: string, id: string) => ({ id: type + id, order: 0, type, [`${type}Id`]: id });
  const year = new Date().getFullYear();
  const flow = (id: string, title: string, date: Date, items: any[] = []) => ({ id, title, date, items });
  const all = [
    flow('later', 'Danach', new Date(year + 2, 0, 1)),
    flow('next', 'NEXT', new Date(year + 1, 0, 1), [item('person', 'p1'), item('person', 'p2'), item('person', 'hidden'), item('place', 'l1')]),
    flow('old', 'Ankunft in Gareth', new Date(year - 1, 2, 14), [item('quest', 'q1')]),
    flow('older', 'Abreise aus Gareth', new Date(year - 2, 3, 4)),
  ];
  const text = (selector: string) => element.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim();
  const groups = () => fixture.componentInstance.groups().map(group => [group.label, ...group.rows.map(row => row.flow.id)]);

  beforeEach(() => {
    localStorage.removeItem('flows-filter');
    user$ = new BehaviorSubject<any>({ id: 'gm', isGM: true });
    live = signal<any>(null);
    beats = { startSession: jasmine.createSpy('startSession').and.resolveTo(true) };
    router = { navigate: jasmine.createSpy('navigate') };
    toast = { show: jasmine.createSpy('show') };
    TestBed.configureTestingModule({
      declarations: [FlowListComponent],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: FlowService, useValue: { getFlows: () => of(all), loaded: signal(true) } },
        { provide: AuthService, useValue: { user$ } },
        { provide: LiveSessionService, useValue: { live } },
        { provide: MentionService, useValue: { getTargets: () => of([
          ['person', 'p1'], ['person', 'p2'], ['place', 'l1'], ['quest', 'q1'],
        ].map(([entityType, entityId]) => ({ entityType, entityId, name: 'x' }))) } },
        { provide: ToastService, useValue: toast },
        { provide: StoryBeatService, useValue: beats },
        { provide: Router, useValue: router },
      ],
    });
    fixture = TestBed.createComponent(FlowListComponent);
    element = fixture.nativeElement;
    fixture.detectChanges();
  });

  afterEach(() => localStorage.removeItem('flows-filter'));

  it('shows the next session as a card and every other one below, newest first', () => {
    expect(text('.next h2')).toBe('NEXT');
    expect(groups()).toEqual([['Geplant', 'later'], [String(year - 1), 'old'], [String(year - 2), 'older']]);
    expect(element.querySelectorAll('.session').length).toBe(3);
  });

  it('counts by type, with singular and plural, only what the viewer can see', () => {
    expect(text('.next .counts')).toBe('2 Personen1 Ort');
    expect(text('.session .counts')).toBe('1 Abenteuer');
  });

  it('filters by title and date, without making a later session the next', () => {
    const list = fixture.componentInstance;
    list.setFilter(`gareth 14.3.${year - 1}`);
    expect(groups()).toEqual([[String(year - 1), 'old']]);
    list.setFilter('danach');
    fixture.detectChanges();
    expect(element.querySelector('.next')).toBeNull();
    expect(groups()).toEqual([['Geplant', 'later']]);
    list.setFilter('gibt es nicht');
    fixture.detectChanges();
    expect(text('.quiet')).toBe('Keine Session passt zum Filter.');
  });

  it('starts the next session and opens it; says so when that failed', async () => {
    await fixture.componentInstance.start(all[1] as any);
    expect(beats.startSession).toHaveBeenCalledOnceWith('next');
    expect(router.navigate).toHaveBeenCalledOnceWith(['/flow', 'next']);
    beats.startSession.and.resolveTo(false);
    await fixture.componentInstance.start(all[1] as any);
    expect(router.navigate).toHaveBeenCalledTimes(1);
    expect(toast.show).toHaveBeenCalled();
  });

  it('offers no start for a session that is running, nor anything to change to players', () => {
    expect(text('.next .te-btn--primary')).toBe('Session starten');
    live.set({ flowId: 'next', title: 'NEXT' });
    fixture.detectChanges();
    expect(element.querySelector('.next .te-btn--primary')).toBeNull();
    live.set(null);
    user$.next({ id: 'player', isGM: false });
    fixture.detectChanges();
    expect(element.querySelector('.next .te-btn--primary')).toBeNull();
    expect(text('.head')).toBe('Sessions');
  });
});
