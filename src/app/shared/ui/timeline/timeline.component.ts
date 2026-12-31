import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, TemplateRef, contentChild, input, output } from '@angular/core';

import type { AccessControlledItem } from '../../../core/models/access-controlled-item';
import { MarkdownComponent } from '../../components/markdown/markdown.component';
import { IconComponent } from '../../icon/icon.component';
import { UiAccessComponent } from '../access/access.component';

export interface TimelineEntry {
  id: string;
  /** The in-game date, already formatted. */
  date: string;
  /** Markdown. */
  text: string;
  /** Shows who can see the entry, to whoever may change that. */
  access?: AccessControlledItem;
  /** Shows the `#editor` template instead of the entry. */
  editing?: boolean;
}

/**
 * The campaign's timeline: in-game date in gold, then the entry. Every entry,
 * in the order given (newest first). With canEdit each has a pencil; the page
 * brings the form as `<ng-template #editor let-id>`. docs/design/components/Timeline.
 */
@Component({
  selector: 'ui-timeline',
  imports: [IconComponent, MarkdownComponent, NgTemplateOutlet, UiAccessComponent],
  template: `
    <ol class="ui-timeline">
      @for (entry of entries(); track entry.id) {
        @if (entry.editing && editor(); as template) {
          <li class="ui-timeline__edit"><ng-container [ngTemplateOutlet]="template" [ngTemplateOutletContext]="{ $implicit: entry.id }" /></li>
        } @else {
          <li>
            <time>{{ entry.date }}</time>
            <app-markdown [text]="entry.text" />
            @if (entry.access || canEdit()) {
              <div class="ui-timeline__actions">
                @if (entry.access; as item) { <ui-access [item]="item" /> }
                @if (canEdit()) {
                  <button type="button" class="te-icon" [attr.aria-label]="'Ereignis bearbeiten' + (entry.date ? ': ' + entry.date : '')"
                    (click)="edit.emit(entry.id)"><app-icon name="pencil" /></button>
                }
              </div>
            }
          </li>
        }
      }
    </ol>
  `,
  styleUrl: './timeline.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class UiTimelineComponent {
  readonly entries = input.required<TimelineEntry[]>();
  readonly canEdit = input(false);
  readonly edit = output<string>();
  protected readonly editor = contentChild<TemplateRef<{ $implicit: string }>>('editor');
}
