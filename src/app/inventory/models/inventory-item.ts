export interface InventoryItem {
  amount: number;
  /** Who or what carries it: free text, not a person's id. */
  character: string;
  id: string;
  name: string;
  owner: string;
}
