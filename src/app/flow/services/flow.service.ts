import { Injectable, inject, signal } from '@angular/core';
import { BehaviorSubject, combineLatest, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import type { EnrichedFlowItem, Flow, FlowItem } from '../models';
import { ApiService } from '../../core/services/api.service';
import { DataService } from '../../core/services/data.service';
import { QuestsService } from '../../quests/services/quests.service';
import { PeopleService } from '../../people/services/people.service';
import { PlaceService } from '../../places/services/place.service';
import { NotesService } from '../../notes/services/notes.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';

const UNIQUE_VIOLATION = '23505';

@Injectable({
  providedIn: 'root'
})
export class FlowService {
  private api = inject(ApiService);
  private data = inject(DataService);
  private realtime = inject(RealtimeService);
  private quests = inject(QuestsService);
  private people = inject(PeopleService);
  private places = inject(PlaceService);
  private notes = inject(NotesService);

  static readonly collection = 'flows';
  static readonly itemsCollection = 'flow_items';
  private flows$: BehaviorSubject<Flow[]>;
  private readonly flowsLoaded = signal(false);
  /** The flows have arrived once; before, an empty list says nothing. */
  readonly loaded = this.flowsLoaded.asReadonly();


  getFlows(): Observable<Flow[]> {
    if (!this.flows$) {
      this.flows$ = new BehaviorSubject<Flow[]>([]);
      this.realtime.watch<any>(
        'flows',
        query => query.select('*, flow_items(*)'),
        'flows',
        ['flow_items'],
      ).pipe(
        map(rows => rows.map(row => this.transformFlow(row)).sort((a, b) => b.date.getTime() - a.date.getTime())),
      ).subscribe(flows => {
        this.flows$.next(flows);
        this.flowsLoaded.set(true);
      });
    }
    return this.flows$;
  }


  getFlowById(id: string): Observable<Flow | null> {
    return this.getFlows().pipe(
      map(flows => flows.find(flow => flow.id === id) || null)
    );
  }


  getEnrichedFlowItems(flowId: string): Observable<EnrichedFlowItem[]> {
    return combineLatest([
      this.getFlowById(flowId),
      this.quests.getQuests(),
      this.people.getPeople(),
      this.places.getPlaces(),
      this.notes.getNotes()
    ]).pipe(
      map(([flow, quests, people, places, notes]) => {
        if (!flow || !flow.items) {
          return [];
        }

        // The services start with an empty list, so an empty one has not loaded.
        const enrich = (item: FlowItem, id: string, all: { id: string }[]) => ({
          ...item,
          entity: all.find(entity => entity.id === id) ?? null,
          pending: all.length === 0,
        }) as EnrichedFlowItem;
        return flow.items.map((item): EnrichedFlowItem => {
          switch (item.type) {
            case 'quest': return enrich(item, item.questId, quests);
            case 'person': return enrich(item, item.personId, people);
            case 'place': return enrich(item, item.placeId, places);
            case 'note': return enrich(item, item.noteId, notes);
          }
        });
      })
    );
  }

  storeFlow(flow: Partial<Flow>, flowId?: string): Promise<{ success: boolean; id?: string }> {
    const cleanedFlow: any = { ...flow };
    delete cleanedFlow.items;
    return this.data.store(cleanedFlow, FlowService.collection, flowId);
  }


  async addItem(flowId: string, item: Partial<FlowItem>): Promise<boolean> {
    return this.addItems(flowId, [item]);
  }


  /** Asks the database, because the watched flows lag behind an insert; null when it could not say. */
  async hasItem(flowId: string, item: Partial<FlowItem>): Promise<boolean | null> {
    const { data, error } = await this.api.from('flow_items' as any)
      .select('id')
      .eq('flow_id', flowId)
      .eq('type', item.type)
      .eq('entity_id', this.getEntityId(item))
      .limit(1) as { data: any; error: any };
    return error ? null : !!data?.length;
  }


  /** Adds items at the end of a flow. */
  async addItems(flowId: string, items: Partial<FlowItem>[]): Promise<boolean> {
    const rows = items
      .map(item => ({ flow_id: flowId, type: item.type, entity_id: this.getEntityId(item) }))
      .filter(row => row.entity_id);
    if (rows.length === 0) return false;

    // sort_order is unique per flow. The watched flows lag behind an insert, so
    // the last position comes from the database, and is read again when
    // someone else took it in between.
    for (let attempt = 0; attempt < 3; attempt++) {
      const last = await this.api.from('flow_items' as any)
        .select('sort_order')
        .eq('flow_id', flowId)
        .order('sort_order', { ascending: false })
        .limit(1) as { data: any; error: any };
      if (last.error) return false;
      const next = Math.max(-1, last.data?.[0]?.sort_order ?? -1) + 1;
      const { error } = await this.api.from('flow_items' as any)
        .insert(rows.map((row, i) => ({ ...row, sort_order: next + i })));
      if (!error) return true;
      if (error.code !== UNIQUE_VIOLATION) return false;
    }
    return false;
  }


  async removeItem(flowId: string, itemId: string): Promise<boolean> {
    const { error } = await this.api.from('flow_items' as any)
      .delete()
      .eq('id', itemId);
    return !error;
  }


  async reorderItems(flowId: string, items: EnrichedFlowItem[]): Promise<boolean> {
    const moved = items
      .map((item, index) => ({ id: item.id, from: item.order, to: index }))
      .filter(move => move.from !== move.to);

    // sort_order is unique per flow, so park moved items on unused negative
    // positions first; writing a target directly would collide with the item
    // still holding it.
    const lowest = Math.min(0, ...items.map(item => item.order));
    const steps = [
      ...moved.map((move, i) => ({ id: move.id, sortOrder: lowest - 1 - i })),
      ...moved.map(move => ({ id: move.id, sortOrder: move.to })),
    ];

    for (const step of steps) {
      const { error } = await this.api.from('flow_items' as any)
        .update({ sort_order: step.sortOrder })
        .eq('id', step.id);
      if (error) return false;
    }
    return true;
  }


  private transformFlow(row: any): Flow {
    const flowItems: FlowItem[] = (row.flow_items || [])
      .sort((a: any, b: any) => a.sort_order - b.sort_order)
      .map((fi: any) => this.transformFlowItem(fi));

    return {
      access: [],
      collection: FlowService.collection,
      date: new Date(row.date),
      id: row.id,
      items: flowItems,
      owner: row.owner_id,
      title: row.title || '',
    };
  }


  private transformFlowItem(row: any): FlowItem {
    const base = { id: row.id, order: row.sort_order };
    switch (row.type) {
      case 'quest':
        return { ...base, type: 'quest', questId: row.entity_id };
      case 'person':
        return { ...base, type: 'person', personId: row.entity_id };
      case 'place':
        return { ...base, type: 'place', placeId: row.entity_id };
      case 'note':
        return { ...base, type: 'note', noteId: row.entity_id };
      default:
        return { ...base, type: row.type, questId: row.entity_id } as any;
    }
  }


  private getEntityId(item: Partial<FlowItem>): string | null {
    switch (item.type) {
      case 'quest': return (item as any).questId || null;
      case 'person': return (item as any).personId || null;
      case 'place': return (item as any).placeId || null;
      case 'note': return (item as any).noteId || null;
      default: return null;
    }
  }
}
