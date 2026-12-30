import { ChangeDetectionStrategy, Component, EventEmitter, Input, OnInit, Output, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, Validators } from '@angular/forms';

import type { PopoverChild } from '../../../shared/models/popover-child';
import { AuthService } from '../../../core/services/auth.service';
import { DataService } from '../../../core/services/data.service';
import { int4 } from '../../../shared/utils/int4';
import { InventoryService } from '../../services/inventory.service';
import type { InventoryItem } from '../../models/inventory-item';

let count = 0;

/** An item's fields: in its row, or in the panel for a new one. */
@Component({
  selector: 'app-edit-item',
  templateUrl: './edit-item.component.html',
  styleUrl: './edit-item.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class EditItemComponent implements OnInit, PopoverChild {
  private readonly auth = inject(AuthService);
  private readonly dataService = inject(DataService);
  private readonly inventory = inject(InventoryService);

  @Input() props: Partial<InventoryItem>;
  @Output() dismissPopover = new EventEmitter<boolean>();

  /** Several items can be open at once, so their field ids must differ. */
  protected readonly uid = `item-${++count}`;
  private readonly items = toSignal(this.inventory.getInventory(), { initialValue: [] as InventoryItem[] });
  protected readonly carriers = computed(() =>
    [...new Set(this.items().map(item => item.character?.trim()).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'de')));
  protected readonly busy = signal(false);
  protected readonly confirmDelete = signal(false);
  protected readonly error = signal<string | null>(null);

  readonly itemForm = new FormGroup({
    amount: new FormControl<number | null>(1, int4(0)),
    // Not only spaces: they are trimmed away.
    character: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/)] }),
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/\S/)] }),
  });

  ngOnInit(): void {
    const { amount = 1, character = '', name = '' } = this.props ?? {};
    this.itemForm.setValue({ amount, character: character ?? '', name });
  }

  async delete(): Promise<void> {
    if (!this.props?.id || this.busy()) return;
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      return;
    }
    this.busy.set(true);
    const deleted = await this.dataService.delete(this.props.id, InventoryService.collection);
    this.busy.set(false);
    if (deleted) this.dismissPopover.emit(true);
    else this.error.set('Der Gegenstand wurde nicht gelöscht.');
  }

  async save(): Promise<void> {
    if (this.busy() || this.itemForm.invalid) return;
    const { amount, character, name } = this.itemForm.getRawValue();
    this.busy.set(true);
    this.error.set(null);
    const { success } = await this.inventory.store({
      amount: amount!,
      character: character.trim(),
      name: name.trim(),
      owner: this.props?.id ? this.props.owner : this.auth.user?.id,
    }, this.props?.id);
    this.busy.set(false);
    if (success) this.dismissPopover.emit(true);
    else this.error.set('Der Gegenstand wurde nicht gespeichert.');
  }
}
