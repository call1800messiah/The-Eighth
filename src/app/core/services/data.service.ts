import { Injectable, inject } from '@angular/core';
import { Observable, of } from 'rxjs';
import { map } from 'rxjs/operators';

import { ApiService } from './api.service';
import { Info } from '../../shared';
import { InfoType } from '../enums/info-type.enum';
import { AuthService } from './auth.service';
import { RealtimeService } from './supabase-realtime.service';

/** Maps DB info_type enum values to InfoType enum. */
const INFO_TYPE_MAP: Record<string, InfoType> = {
  appearance: InfoType.Appearance,
  background: InfoType.Background,
  note: InfoType.Note,
  character: InfoType.Character,
  goals: InfoType.Goals,
  reward: InfoType.Reward,
};

/** Reverse mapping: InfoType enum → DB string. */
const INFO_TYPE_TO_DB: Record<number, string> = {
  [InfoType.Appearance]: 'appearance',
  [InfoType.Background]: 'background',
  [InfoType.Note]: 'note',
  [InfoType.Character]: 'character',
  [InfoType.Goals]: 'goals',
  [InfoType.Reward]: 'reward',
};

/** Maps plural collection names to singular entity_type used in DB. */
const COLLECTION_TO_ENTITY_TYPE: Record<string, string> = {
  people: 'person',
  places: 'place',
  quests: 'quest',
};

@Injectable({
  providedIn: 'root'
})
export class DataService {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private realtime = inject(RealtimeService);




  async delete(itemId: string, collection: string): Promise<boolean> {
    const { error } = await this.api.from(collection as any)
      .delete()
      .eq('id', itemId);
    if (error) {
      console.error(error);
      return false;
    }
    return true;
  }


  getInfos(id: string, collection: string): Observable<Map<InfoType, Info[]>> {
    const entityType = COLLECTION_TO_ENTITY_TYPE[collection] || collection;
    return this.realtime.watch<any>(
      'info_boxes',
      query => query
        .select('*')
        .eq('entity_type', entityType)
        .eq('entity_id', id),
      `info_boxes:${entityType}:${id}`,
    ).pipe(
      map(rows => this.transformInfos(rows)),
    );
  }


  /**
   * The info entries of many entities by entity id, through one watch: a
   * watch per entity would run a long session flow into the realtime
   * server's channel limit.
   */
  getInfosOf(ids: string[]): Observable<Map<string, Map<InfoType, Info[]>>> {
    if (!ids.length) {
      return of(new Map());
    }
    return this.realtime.watch<any>(
      'info_boxes',
      query => query.select('*').in('entity_id', ids),
    ).pipe(
      map(rows => {
        const byEntity = new Map<string, any[]>();
        for (const row of rows) {
          byEntity.set(row.entity_id, [...(byEntity.get(row.entity_id) ?? []), row]);
        }
        return new Map([...byEntity].map(([id, own]) => [id, this.transformInfos(own)]));
      }),
    );
  }


  /**
   * Inserts (no id) or updates a row. `owned: false` is for tables without an
   * `owner_id` column, such as rules: no owner is mapped or defaulted.
   */
  async store(
    item: any, collection: string, id?: string, { owned = true }: { owned?: boolean } = {},
  ): Promise<{ success: boolean; id?: string }> {
    const storeItem = { ...item };

    // Remove Firebase-specific fields that don't exist in Supabase
    delete storeItem.access;
    delete storeItem.collection;
    delete storeItem.isPrivate;

    // Map owner → owner_id
    if (owned && storeItem.owner && !storeItem.owner_id) {
      storeItem.owner_id = storeItem.owner;
    }
    delete storeItem.owner;

    // Set owner_id for new items
    if (owned && !id && !storeItem.owner_id && this.auth.user) {
      storeItem.owner_id = this.auth.user.id;
    }

    if (id) {
      // Update existing
      delete storeItem.id;
      // RLS turns a forbidden update into one that changes no row, without an
      // error; asking for the row back is the only way to tell.
      const { data, error } = await this.api.from(collection as any)
        .update(storeItem)
        .eq('id', id)
        .select('id');
      if (error) {
        console.error(error);
        return { success: false };
      }
      if (!data?.length) {
        return { success: false };
      }
      return { success: true, id };
    } else {
      // Insert new
      delete storeItem.id;
      const { data, error } = await this.api.from(collection as any)
        .insert(storeItem)
        .select('id')
        .single() as { data: any; error: any };
      if (error) {
        console.error(error);
        return { success: false };
      }
      return { success: true, id: data?.id };
    }
  }


  async storeInfo(info: any, collection: string, parentId: string, infoId?: string): Promise<{ success: boolean; id?: string }> {
    const entityType = COLLECTION_TO_ENTITY_TYPE[collection] || collection;
    const dbType = INFO_TYPE_TO_DB[info.type] || 'note';

    if (infoId) {
      // RLS turns a forbidden update into one that changes no row, without an
      // error; asking for the row back is the only way to tell.
      const { data, error } = await this.api.from('info_boxes' as any)
        .update({ content: info.content, type: dbType, modified_at: new Date().toISOString() })
        .eq('id', infoId)
        .select('id');
      if (error) {
        console.error(error);
        return { success: false };
      }
      if (!data?.length) {
        return { success: false };
      }
      return { success: true, id: infoId };
    } else {
      const { data, error } = await this.api.from('info_boxes' as any)
        .insert({
          content: info.content,
          type: dbType,
          entity_type: entityType,
          entity_id: parentId,
          owner_id: info.owner || this.auth.user?.id,
        })
        .select('id')
        .single() as { data: any; error: any };
      if (error) {
        console.error(error);
        return { success: false };
      }
      return { success: true, id: data?.id };
    }
  }


  /** False also when RLS let the delete remove no row (see storeInfo). */
  async deleteInfo(infoId: string): Promise<boolean> {
    const { data, error } = await this.api.from('info_boxes' as any)
      .delete()
      .eq('id', infoId)
      .select('id');
    if (error) {
      console.error(error);
      return false;
    }
    return !!data?.length;
  }


  private transformInfos(rows: any[]): Map<InfoType, Info[]> {
    return rows.reduce((all: Map<InfoType, Info[]>, row: any) => {
      const infoType = INFO_TYPE_MAP[row.type] ?? InfoType.Note;
      let typeArray = all.get(infoType);
      if (!typeArray) {
        typeArray = [];
        all.set(infoType, typeArray);
      }
      typeArray.push({
        access: [],
        collection: 'info_boxes',
        content: row.content,
        created: row.created_at ? new Date(row.created_at) : null,
        id: row.id,
        modified: row.modified_at ? new Date(row.modified_at) : null,
        owner: row.owner_id,
        type: infoType,
      });
      return all;
    }, new Map<InfoType, Info[]>());
  }
}
