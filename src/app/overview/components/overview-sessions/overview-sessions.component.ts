import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import type { OverviewSession } from '../../sessions';

const LABELS: Record<OverviewSession['kind'], string> = { last: 'Letzte', next: 'Nächste' };

/** The last session (for a GM also the next one), with the titles of its items by type. */
@Component({
  selector: 'app-overview-sessions',
  templateUrl: './overview-sessions.component.html',
  styleUrl: './overview-sessions.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class OverviewSessionsComponent {
  readonly sessions = input.required<OverviewSession[]>();

  protected head(session: OverviewSession): string {
    return [LABELS[session.kind], session.flow.date.toLocaleDateString('de-DE'), session.flow.title?.trim()]
      .filter(Boolean).join(' · ');
  }
}
