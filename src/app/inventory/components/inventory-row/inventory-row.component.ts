import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, linkedSignal, output, signal, untracked, viewChild } from '@angular/core';

import { ToastService } from '../../../core/services/toast.service';
import { INT4_MAX } from '../../../shared/utils/int4';
import type { InventoryItem } from '../../models/inventory-item';
import { InventoryService } from '../../services/inventory.service';

/** One item in its carrier's block: amount, name, − / +. docs/design/components/InventoryBlock. */
@Component({
  selector: 'app-inventory-row',
  templateUrl: './inventory-row.component.html',
  styleUrl: './inventory-row.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
  host: { '[class.editing]': 'editing()' },
})
export class InventoryRowComponent {
  private readonly injector = inject(Injector);
  private readonly inventory = inject(InventoryService);
  private readonly toast = inject(ToastService);

  readonly item = input.required<InventoryItem>();
  readonly canEdit = input(false);
  readonly editing = input(false);
  /** The item with the amount shown, which may not be stored yet. */
  readonly edit = output<InventoryItem>();
  readonly done = output<void>();

  protected readonly typing = signal(false);
  /** What the field began with; a change from elsewhere must not replace what is being typed. */
  protected readonly start = signal(0);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly saving = signal(false);
  /**
   * The amount asked for, shown at once so quick clicks add up. The live
   * item takes over with its next change after the last save.
   */
  private readonly wanted = linkedSignal<InventoryItem, number | null>({
    source: this.item,
    computation: (_, previous) => untracked(this.saving) ? previous?.value ?? null : null,
  });
  protected readonly amount = computed(() => this.wanted() ?? this.item().amount);

  type(): void {
    this.start.set(this.amount());
    this.typing.set(true);
    afterNextRender(() => this.field()?.nativeElement.select(), { injector: this.injector });
  }

  /** Enter also blurs the field as it goes, so only the first call counts. */
  enter(text: string): void {
    if (!this.typing()) return;
    this.typing.set(false);
    const amount = Number(text);
    // Left as it was: nothing was meant to change, whatever happened elsewhere.
    if (text.trim() && Number.isInteger(amount) && amount !== this.start()) void this.set(amount);
  }

  async set(amount: number): Promise<void> {
    if (amount < 0 || amount > INT4_MAX || amount === this.amount()) return;
    this.wanted.set(amount);
    if (this.saving()) return;
    this.saving.set(true);
    const id = this.item().id;
    let saved: number | null = null;
    // One save at a time, so an older amount can never arrive last.
    while (this.wanted() !== null && this.wanted() !== saved) {
      saved = this.wanted()!;
      const { success } = await this.inventory.store({ amount: saved }, id);
      if (!success) {
        this.wanted.set(null);
        this.toast.show(`Die Anzahl von „${this.item().name}“ wurde nicht gespeichert.`);
      }
    }
    this.saving.set(false);
  }
}
