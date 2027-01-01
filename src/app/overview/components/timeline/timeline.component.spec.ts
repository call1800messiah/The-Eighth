import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BehaviorSubject, of } from 'rxjs';

import { CalendarService } from '../../../core/calendar/calendar.service';
import { AuthService } from '../../../core/services/auth.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { TimelineService } from '../../services/timeline.service';
import { TimelineComponent } from './timeline.component';

describe('TimelineComponent', () => {
  let fixture: ComponentFixture<TimelineComponent>;
  let events$: BehaviorSubject<any[]>;
  const el = () => fixture.nativeElement as HTMLElement;
  const list = () => el().querySelector('ui-timeline') as any;
  const battle = { id: 'e1', content: 'Schlacht', date: { day: 5, precision: 'day' }, dateLegacy: null };
  const old = { id: 'e2', content: 'Früher', date: null, dateLegacy: 'Ingerimm 1036' };

  function create(user: any, events: any[] = [battle, old]) {
    events$ = new BehaviorSubject(events);
    TestBed.configureTestingModule({
      declarations: [TimelineComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: AuthService, useValue: { user$: of(user) } },
        { provide: CalendarService, useValue: { displayCalendar$: of('x'), format: (date: any) => date ? `Tag ${date.day}` : '' } },
        { provide: TimelineService, useValue: { getTimeline: () => of({ id: 't', owner: 'owner' }), getEvents: () => events$ } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(TimelineComponent);
    fixture.componentRef.setInput('timelineId', 't');
    fixture.detectChanges();
  }

  it('shows every event with its date, or the old text', () => {
    create({ id: 'p', isGM: false });
    expect(list().entries.map((entry: any) => [entry.date, entry.text])).toEqual([['Tag 5', 'Schlacht'], ['Ingerimm 1036', 'Früher']]);
  });

  it('lets GMs and the timeline\'s owner write, as the database does', () => {
    for (const [user, allowed] of [[{ id: 'p', isGM: false }, false], [{ id: 'owner', isGM: false }, true], [{ id: 'gm', isGM: true }, true]] as const) {
      create(user);
      expect(list().canEdit).toBe(allowed);
      expect(!!el().querySelector('h2 button')).toBe(allowed);
      TestBed.resetTestingModule();
    }
  });

  it('keeps an event that is being edited as it was', () => {
    create({ id: 'gm', isGM: true });
    fixture.componentInstance.edit('e1');
    events$.next([old]);
    fixture.detectChanges();
    expect(list().entries.map((entry: any) => [entry.id, entry.editing])).toEqual([['e2', false], ['e1', true]]);
  });

  it('is invisible to players while empty', () => {
    create({ id: 'p', isGM: false }, []);
    expect(el().querySelector('section')).toBeNull();
  });
});
