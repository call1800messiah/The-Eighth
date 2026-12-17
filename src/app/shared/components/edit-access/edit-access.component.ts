import { Component, EventEmitter, Input, OnInit, Output, ChangeDetectionStrategy, inject } from '@angular/core';

import type { PopoverChild } from '../../models/popover-child';
import type { User } from '../../../core/models/user';
import type { EditAccessProps } from '../../models/edit-access-props';
import { UserService } from '../../../core/services/user.service';
import { ApiService } from '../../../core/services/api.service';
import { RealtimeService } from '../../../core/services/supabase-realtime.service';
import { getEntityType } from '../../utils/entity-type';



@Component({
  selector: 'app-edit-access',
  templateUrl: './edit-access.component.html',
  styleUrls: ['./edit-access.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class EditAccessComponent implements OnInit, PopoverChild {
  private api = inject(ApiService);
  private realtime = inject(RealtimeService);
  private userService = inject(UserService);

  @Input() props: EditAccessProps;
  @Output() dismissPopover = new EventEmitter<boolean>();
  selected: {[id: string]: boolean};
  users: User[];

  constructor() {
    this.userService.getUsers().subscribe(users => {
      // Agents (Claude) get what their role allows, never access through sharing.
      this.users = users.filter(u => !u.isAssistant);
    });
  }

  ngOnInit(): void {
    this.api.from('document_access' as any)
      .select('user_id')
      .eq('entity_type', getEntityType(this.props.collection))
      .eq('entity_id', this.props.documentId)
      .then(({ data, error }) => {
        const accessUserIds = (data || []).map((row: any) => row.user_id);
        this.selected = this.users.reduce((all, user) => {
          // GMs and the owner always have access via RLS, not stored in document_access
          all[user.id] = user.isGM || user.id === this.props.ownerId || accessUserIds.includes(user.id);
          return all;
        }, {});
      });
  }



  accessChanged(event, user: User) {
    this.selected[user.id] = event.target.checked;
  }


  async save() {
    // GMs and the owner have access through RLS, not through document_access.
    const gmIds = new Set(this.users.filter(u => u.isGM).map(u => u.id));
    const selectedUserIds = Object.entries(this.selected)
      .filter(([id, selected]) => selected && !gmIds.has(id) && id !== this.props.ownerId)
      .map(([id]) => id);

    // One transaction: the entity's sharing, and the same grants and revokes
    // on the display images the user may share.
    const { data, error } = await this.api.rpc('set_entity_access', {
      p_entity_type: getEntityType(this.props.collection),
      p_entity_id: this.props.documentId,
      p_user_ids: selectedUserIds,
    });
    if (error) {
      console.error('Saving access failed', error);
      return;
    }

    // Broadcast so other clients (including users who lost access) re-fetch
    for (const entityType of data ?? []) {
      this.realtime.broadcastAccessChange(entityType);
    }

    this.dismissPopover.emit(true);
  }


  allowAccessForAll() {
    Object.keys(this.selected).forEach((id) => {
      this.selected[id] = true;
    });
  }
}
