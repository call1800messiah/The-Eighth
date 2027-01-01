import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import type { Timeline } from '../models/timeline';
import type { HistoricEvent } from '../models/historic-event';
import { readDate, storeDate } from '../../core/calendar/date-columns';
import { DataService } from '../../core/services/data.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';



@Injectable({
  providedIn: 'root'
})
export class TimelineService {
  private data = inject(DataService);
  private realtime = inject(RealtimeService);

  static readonly collection = 'timelines';
  static readonly eventsCollection = 'historic_events';
  private readonly timelineEvents: Record<string, Observable<HistoricEvent[]>> = {};



  /** Every event the viewer can see, newest first; undated ones on top. */
  getEvents(timelineId: string): Observable<HistoricEvent[]> {
    if (!this.timelineEvents[timelineId]) {
      this.timelineEvents[timelineId] = this.realtime.watch<any>(
        'historic_events',
        query => query
          .select('*')
          .eq('timeline_id', timelineId)
          .order('date_day', { ascending: false, nullsFirst: true })
          .order('created_at', { ascending: false }),
        `historic_events:${timelineId}`,
      ).pipe(
        map((rows) => this.transformEvents(rows)),
      );
    }
    return this.timelineEvents[timelineId];
  }


  getTimeline(id: string): Observable<Timeline> {
    return this.realtime.watchOne<any>('timelines', id).pipe(
      map((row) => ({
        id: row.id,
        name: row.name,
        owner: row.owner_id,
        events: this.getEvents(row.id),
      })),
    );
  }


  store(event: Partial<HistoricEvent>, eventId?: string) {
    const dbEvent: any = { ...event };
    storeDate(dbEvent, 'date');
    return this.data.store(dbEvent, TimelineService.eventsCollection, eventId);
  }



  private transformEvents(rows: any[]): HistoricEvent[] {
    return rows.map(row => ({
      access: [],
      collection: TimelineService.eventsCollection,
      content: row.content,
      created: row.created_at ? new Date(row.created_at) : null,
      date: readDate(row.date_day, row.date_precision),
      dateLegacy: row.date_legacy ?? null,
      id: row.id,
      modified: row.modified_at ? new Date(row.modified_at) : null,
      owner: row.owner_id,
      type: row.type,
    }));
  }
}
