import { Injectable, inject, signal } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { InventoryItem } from '../models/inventory-item';
import { DataService } from '../../core/services/data.service';
import { RealtimeService } from '../../core/services/supabase-realtime.service';



@Injectable({
  providedIn: 'root'
})
export class InventoryService {
  private data = inject(DataService);
  private realtime = inject(RealtimeService);

  public static readonly collection = 'inventory';
  private inventory$: BehaviorSubject<InventoryItem[]>;
  private readonly inventoryLoaded = signal(false);
  /** They have arrived once; before, an empty list says nothing. */
  readonly loaded = this.inventoryLoaded.asReadonly();



  getInventory(): Observable<InventoryItem[]> {
    if (!this.inventory$) {
      this.inventory$ = new BehaviorSubject([]);
      this.realtime.watch<any>(
        'inventory',
        undefined,
        'inventory',
      ).pipe(
        map(InventoryService.transformInventory),
      ).subscribe(inventory => {
        this.inventory$.next(inventory);
        this.inventoryLoaded.set(true);
      });
    }
    return this.inventory$;
  }


  store(item: Partial<InventoryItem>, itemId?: string) {
    return this.data.store(item, InventoryService.collection, itemId);
  }



  private static transformInventory(rows: any[]): InventoryItem[] {
    return rows.map(row => ({
      id: row.id,
      amount: row.amount,
      character: row.character,
      name: row.name,
      owner: row.owner_id,
    })).sort((a, b) => a.name.localeCompare(b.name));
  }
}
