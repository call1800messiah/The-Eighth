import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { PopoverService } from '../../../core/services/popover.service';
import { PeopleService } from '../../../people/services/people.service';
import { createComponentTestProviders } from '../../../testing/supabase-test-helpers';
import { InventoryService } from '../../services/inventory.service';
import { EditItemComponent } from '../edit-item/edit-item.component';
import { ListComponent } from './list.component';

describe('Inventory ListComponent', () => {
  const sword = { id: 'a', name: 'Schwert', character: 'Alrik', amount: 1, owner: 'user-1' };
  const rope = { id: 'b', name: 'Seil', character: 'Bosper', amount: 2, owner: 'other' };

  function create(): any {
    TestBed.configureTestingModule({
      declarations: [ListComponent],
      providers: [
        ...createComponentTestProviders(),
        { provide: InventoryService, useValue: { getInventory: () => of([sword, rope]), loaded: () => true } },
        { provide: PeopleService, useValue: { getPeople: () => of([
          { id: 'n', name: 'Alrik Wirt', owner: 'gm' }, { id: 'p', name: 'Alrik Held', owner: 'user-1', pc: true },
        ]) } },
      ],
      schemas: [NO_ERRORS_SCHEMA],
    });
    const fixture = TestBed.createComponent(ListComponent);
    fixture.detectChanges();
    return fixture.componentInstance;
  }
  const names = (list: any) => list.blocks().map((block: any) => block.name);

  afterEach(() => localStorage.removeItem('inventory-filter'));

  it('filters by name and carrier and keeps the filter', () => {
    const list = create();
    list.setFilter('schwert alrik');
    expect(names(list)).toEqual(['Alrik']);
    list.setFilter('alrik | seil');
    expect(names(list)).toEqual(['Alrik', 'Bosper']);
    expect(localStorage.getItem('inventory-filter')).toBe('alrik | seil');
  });

  it('keeps an item being edited despite the filter', () => {
    const list = create();
    list.edited.start(rope);
    list.setFilter('schwert');
    expect(names(list)).toEqual(['Alrik', 'Bosper']);
  });

  it('finds the carrier by first name, a player character before others', () => {
    expect(create().carriers().get('Alrik').id).toBe('p');
  });

  it('lets only the owner or a GM edit, and presets the carrier of a new item', () => {
    const list = create();
    expect([list.canEdit(sword), list.canEdit(rope)]).toEqual([true, false]);
    list.add('Bosper');
    expect(TestBed.inject(PopoverService).showPopover).toHaveBeenCalledWith('Neuer Gegenstand', EditItemComponent, { character: 'Bosper' });
    list.add('');
    expect(TestBed.inject(PopoverService).showPopover).toHaveBeenCalledWith('Neuer Gegenstand', EditItemComponent, {});
  });
});
