import type { InventoryItem } from './models/inventory-item';

export interface CarrierBlock {
  name: string;
  /** As stored on a new item; empty for the block without one. */
  carrier: string;
  items: InventoryItem[];
  /** All its items together. */
  pieces: number;
}

/** The carrier is typed by hand, so "Thalio " and "Thalio" are one. */
export const carrierOf = (item: InventoryItem): string => item.character?.trim() || 'Ohne Träger';

/** One block per carrier, whoever has the most entries first; items alphabetical. */
export function carrierBlocks(items: readonly InventoryItem[]): CarrierBlock[] {
  const blocks = new Map<string, InventoryItem[]>();
  for (const item of items) {
    blocks.set(carrierOf(item), [...(blocks.get(carrierOf(item)) ?? []), item]);
  }
  return [...blocks.entries()]
    .map(([name, own]) => ({
      name,
      carrier: own[0].character?.trim() ?? '',
      items: own.sort((a, b) => a.name.localeCompare(b.name, 'de')),
      pieces: own.reduce((sum, item) => sum + item.amount, 0),
    }))
    .sort((a, b) => b.items.length - a.items.length || a.name.localeCompare(b.name, 'de'));
}
