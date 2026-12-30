import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import type { PopoverChild } from '../../models/popover-child';
import type { User } from '../../../core/models/user';
import type { EditAccessProps } from '../../models/edit-access-props';
import { UserService } from '../../../core/services/user.service';
import { ApiService } from '../../../core/services/api.service';
import { RealtimeService } from '../../../core/services/supabase-realtime.service';
import { getEntityType } from '../../utils/entity-type';

/** Who may see one item, in the panel. For several items see UiAccessPopoverComponent. */
@Component({
  selector: 'app-edit-access',
  templateUrl: './edit-access.component.html',
  styleUrls: ['./edit-access.component.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class EditAccessComponent implements OnInit, PopoverChild {
  private readonly api = inject(ApiService);
  private readonly realtime = inject(RealtimeService);
  private readonly users = toSignal(inject(UserService).getUsers(), { initialValue: [] as User[] });

  @Input() props: EditAccessProps;
  @Output() dismissPopover = new EventEmitter<boolean>();

  /**
   * Who can be given access. GMs see everything through RLS, and agents
   * (Claude) get what their role allows, never access through sharing.
   */
  readonly members = computed(() => this.users().filter(user => !user.isGM && !user.isAssistant));
  /** The ticked users; null until the access is read. */
  readonly granted = signal<ReadonlySet<string> | null>(null);
  /** Saving before both the access and the users are there would revoke it from everyone. */
  protected readonly ready = computed(() => !!this.granted() && this.members().length > 0);
  readonly error = signal<string | null>(null);
  protected readonly saving = signal(false);

  async ngOnInit(): Promise<void> {
    const { data, error } = await this.api.from('document_access' as any)
      .select('user_id')
      .eq('entity_type', getEntityType(this.props.collection))
      .eq('entity_id', this.props.documentId) as { data: any[] | null; error: any };
    if (error) {
      console.error('Reading access failed', error);
      this.error.set('Der Zugriff konnte nicht gelesen werden. Bitte später noch einmal versuchen.');
      return;
    }
    this.granted.set(new Set((data ?? []).map(row => row.user_id)));
  }

  toggle(id: string): void {
    this.granted.update(granted => {
      const next = new Set(granted);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  }

  setAll(access: boolean): void {
    this.granted.set(new Set(access ? this.members().map(member => member.id) : []));
  }

  async save(): Promise<void> {
    const granted = this.granted();
    if (!granted || !this.ready() || this.saving()) return;
    // The owner has access through RLS, not through document_access.
    const userIds = this.members().map(member => member.id).filter(id => granted.has(id) && id !== this.props.ownerId);

    this.saving.set(true);
    this.error.set(null);
    // One transaction: the entity's sharing, and the same grants and revokes
    // on the display images the user may share.
    const { data, error } = await this.api.rpc('set_entity_access', {
      p_entity_type: getEntityType(this.props.collection),
      p_entity_id: this.props.documentId,
      p_user_ids: userIds,
    });
    this.saving.set(false);
    if (error) {
      console.error('Saving access failed', error);
      this.error.set('Der Zugriff wurde nicht geändert.');
      return;
    }

    // Broadcast so other clients (including users who lost access) re-fetch
    for (const entityType of data ?? []) {
      this.realtime.broadcastAccessChange(entityType);
    }

    this.dismissPopover.emit(true);
  }
}
