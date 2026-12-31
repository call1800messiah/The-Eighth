import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, inject, signal } from '@angular/core';
import { FormControl, FormGroup, Validators } from '@angular/forms';
import type { InGameDate } from '@the-eighth/fantasy-calendar';

import { HistoricEventType } from '../../../core/enums/historic-event-type.enum';
import { DataService } from '../../../core/services/data.service';
import type { PopoverChild } from '../../../shared/models/popover-child';
import type { HistoricEvent } from '../../models/historic-event';
import { TimelineService } from '../../services/timeline.service';

export interface EditEventProps {
  /** None for a new one. */
  event?: HistoricEvent;
  /** The timeline's id. */
  parent: string;
}

let count = 0;

/** An event's fields: in its place on the timeline, or in the panel for a new one. */
@Component({
  selector: 'app-edit-event',
  templateUrl: './edit-event.component.html',
  styleUrl: './edit-event.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class EditEventComponent implements OnInit, PopoverChild {
  private readonly data = inject(DataService);
  private readonly timeline = inject(TimelineService);

  @Input() props: EditEventProps;
  @Output() dismissPopover = new EventEmitter<boolean>();

  /** Several events can be open at once, so their field ids must differ. */
  protected readonly uid = `event-${++count}`;
  protected readonly busy = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly error = signal<string | null>(null);
  /** The user discarded the old date text; cleared on save. */
  protected discardedLegacy = false;

  readonly eventForm = new FormGroup({
    content: new FormControl('', { nonNullable: true, validators: Validators.required }),
    date: new FormControl<InGameDate | null>(null),
  });

  ngOnInit(): void {
    const event = this.props.event;
    if (event) this.eventForm.reset({ content: event.content, date: event.date });
  }

  async delete(): Promise<void> {
    const event = this.props.event;
    if (!event || this.busy()) return;
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      return;
    }
    this.busy.set(true);
    const deleted = await this.data.delete(event.id, TimelineService.eventsCollection);
    this.busy.set(false);
    if (deleted) this.dismissPopover.emit(true);
    else this.error.set('Das Ereignis wurde nicht gelöscht.');
  }

  async save(): Promise<void> {
    if (this.busy()) return;
    if (this.eventForm.invalid) {
      this.eventForm.markAllAsTouched();
      return;
    }
    const id = this.props.event?.id;
    const event = {
      ...this.eventForm.getRawValue(),
      modified_at: new Date().toISOString(),
      ...(!id && { timeline_id: this.props.parent, type: HistoricEventType.Standard }),
      ...(this.discardedLegacy && { dateLegacy: null }),
    };
    this.busy.set(true);
    this.error.set(null);
    const { success } = await this.timeline.store(event, id);
    this.busy.set(false);
    if (success) this.dismissPopover.emit(true);
    else this.error.set('Das Ereignis wurde nicht gespeichert.');
  }
}
