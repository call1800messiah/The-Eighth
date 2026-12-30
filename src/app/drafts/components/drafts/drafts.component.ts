import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DateTime } from 'luxon';

import { AuthService } from '../../../core/services/auth.service';
import { DRAFT_TYPE_LABELS, Draft, DraftsService, McpConnection } from '../../../core/services/drafts.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { ToastService } from '../../../core/services/toast.service';

/**
 * GM page for Claude: drafts to review, the connections that may create
 * them, and how to connect.
 */
@Component({
  selector: 'app-drafts',
  templateUrl: './drafts.component.html',
  styleUrl: './drafts.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class DraftsComponent {
  private readonly service = inject(DraftsService);
  private readonly toast = inject(ToastService);

  protected readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  protected readonly connections = toSignal(this.service.getConnections());
  protected readonly drafts = toSignal(this.service.getDrafts());
  /** Draft or connection currently being changed, so its buttons disable. */
  protected readonly busy = signal<string | null>(null);
  /** The one whose Verwerfen or Trennen was clicked once. */
  protected readonly confirming = signal<string | null>(null);
  protected readonly endpoint = new URL('/mcp', window.location.origin).href;
  protected readonly command = `claude mcp add --transport http the-eighth ${this.endpoint}`;
  protected readonly typeLabels = DRAFT_TYPE_LABELS;

  constructor() {
    inject(NavigationService).setPageLabel('Entwürfe');
  }

  protected day(date: Date): string {
    return DateTime.fromJSDate(date).setLocale('de').toLocaleString(DateTime.DATE_MED);
  }

  protected moment(date: Date): string {
    return DateTime.fromJSDate(date).setLocale('de').toLocaleString(DateTime.DATETIME_MED);
  }

  async publish(draft: Draft): Promise<void> {
    await this.run(draft.id, () => this.service.publish(draft.type, draft.id), `„${draft.name}“ wurde nicht freigegeben.`);
  }

  async discard(draft: Draft): Promise<void> {
    if (!this.confirmed(draft.id)) return;
    await this.run(draft.id, () => this.service.discard(draft.type, draft.id), `„${draft.name}“ wurde nicht verworfen.`);
  }

  async revoke(connection: McpConnection): Promise<void> {
    if (!this.confirmed(connection.id)) return;
    await this.run(connection.id, () => this.service.revoke(connection.id), `„${connection.clientName}“ wurde nicht getrennt.`);
  }

  async copy(text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.toast.show('Kopiert.');
    } catch {
      this.toast.show('Der Browser erlaubt das Kopieren hier nicht.');
    }
  }

  /** The first click only asks; the button then says what the second does. */
  private confirmed(id: string): boolean {
    const confirmed = this.confirming() === id;
    this.confirming.set(confirmed ? null : id);
    return confirmed;
  }

  private async run(id: string, action: () => Promise<boolean>, failed: string): Promise<void> {
    this.busy.set(id);
    try {
      if (!await action()) this.toast.show(failed);
    } finally {
      this.busy.set(null);
    }
  }
}
