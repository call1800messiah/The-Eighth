import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { switchMap } from 'rxjs/operators';

import { CalendarService } from '../../../core/calendar/calendar.service';
import { AuthService } from '../../../core/services/auth.service';
import { PopoverService } from '../../../core/services/popover.service';
import type { TimelineEntry } from '../../../shared/ui/timeline/timeline.component';
import { EditedItems } from '../../../shared/utils/edited-items';
import type { HistoricEvent } from '../../models/historic-event';
import { TimelineService } from '../../services/timeline.service';
import { EditEventComponent } from '../edit-event/edit-event.component';

/** The campaign's timeline on the Übersicht; events are edited where they stand. */
@Component({
  selector: 'app-timeline',
  templateUrl: './timeline.component.html',
  styleUrl: './timeline.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class TimelineComponent {
  private readonly calendar = inject(CalendarService);
  private readonly popover = inject(PopoverService);
  private readonly service = inject(TimelineService);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  private readonly displayCalendar = toSignal(this.calendar.displayCalendar$);

  readonly timelineId = input.required<string>();

  protected readonly timeline = toSignal(toObservable(this.timelineId).pipe(switchMap(id => this.service.getTimeline(id))));
  private readonly live = toSignal(toObservable(this.timelineId).pipe(switchMap(id => this.service.getEvents(id))));
  protected readonly loaded = computed(() => !!this.live());

  protected readonly edited = new EditedItems<HistoricEvent>();
  protected readonly events = computed(() => this.edited.hold(this.live() ?? []));
  protected readonly entries = computed<TimelineEntry[]>(() => {
    const calendar = this.displayCalendar();
    return this.events().map(event => ({
      id: event.id,
      date: this.calendar.format(event.date, calendar) || event.dateLegacy || '',
      text: event.content,
      access: event,
      editing: this.edited.has(event.id),
    }));
  });
  /** As in RLS: whoever owns the timeline, and GMs. */
  protected readonly canEdit = computed(() => {
    const user = this.user();
    const timeline = this.timeline();
    return !!user && !!timeline && (!!user.isGM || user.id === timeline.owner);
  });

  protected event(id: string): HistoricEvent | undefined {
    return this.events().find(event => event.id === id);
  }

  edit(id: string): void {
    const event = this.event(id);
    if (event) this.edited.start(event);
  }

  add(): void {
    this.popover.showPopover('Neues Ereignis', EditEventComponent, { parent: this.timelineId() });
  }
}
