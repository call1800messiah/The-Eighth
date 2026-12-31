import { HistoricEvent } from './historic-event';
import { Observable } from 'rxjs';

export interface Timeline {
  id: string;
  name: string;
  /** They and GMs write its events. */
  owner: string | null;
  events: Observable<HistoricEvent[]>;
}
