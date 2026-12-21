import { ChangeDetectionStrategy, Component, input } from '@angular/core';

import { MarkdownComponent } from '../../components/markdown/markdown.component';

export interface TimelineEntry {
  id: string;
  /** The in-game date, already formatted. */
  date: string;
  /** Markdown. */
  text: string;
}

/**
 * The campaign's timeline: in-game date in gold, then the entry. Every entry,
 * in the order given (newest first). docs/design/components/Timeline.
 */
@Component({
  selector: 'ui-timeline',
  imports: [MarkdownComponent],
  template: `
    <ol class="ui-timeline">
      @for (entry of entries(); track entry.id) {
        <li>
          <time>{{ entry.date }}</time>
          <app-markdown [text]="entry.text" />
        </li>
      }
    </ol>
  `,
  styleUrl: './timeline.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiTimelineComponent {
  readonly entries = input.required<TimelineEntry[]>();
}
