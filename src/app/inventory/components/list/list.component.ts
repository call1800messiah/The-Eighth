import { Component, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { BehaviorSubject, combineLatest, Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { faPlus } from '@fortawesome/free-solid-svg-icons';

import { InventoryService } from '../../services/inventory.service';
import { InventoryItem } from '../../models/inventory-item';
import { PopoverService } from '../../../core/services/popover.service';
import { EditItemComponent } from '../edit-item/edit-item.component';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';



@Component({
  selector: 'app-list',
  templateUrl: './list.component.html',
  styleUrls: ['./list.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class ListComponent implements OnInit {
  private inventory = inject(InventoryService);
  private popover = inject(PopoverService);

  faPlus = faPlus;
  filteredItems$: Observable<InventoryItem[]>;
  filterText: BehaviorSubject<string>;
  initialFilterText: string;

  constructor() {
    this.initialFilterText = localStorage.getItem('inventory-filter') || '';
    this.filterText = new BehaviorSubject<string>(this.initialFilterText);
    this.filteredItems$ = combineLatest([
      this.inventory.getInventory(),
      this.filterText,
    ]).pipe(
      map(this.filterItems)
    );
  }

  ngOnInit(): void {
  }


  onFilterChanged(text: string) {
    localStorage.setItem('inventory-filter', text);
    this.filterText.next(text);
  }


  showAddDialog() {
    this.popover.showPopover('Neuer Gegenstand', EditItemComponent);
  }


  showEditDialog(item: InventoryItem) {
    this.popover.showPopover('Gegenstand bearbeiten', EditItemComponent, item);
  }


  private filterItems(data): InventoryItem[] {
    const [items, text] = data;
    const query = parseFilterQuery(text);
    return items.filter((item: InventoryItem) => matchesFilterQuery(query, [item.name, item.character]));
  }
}
