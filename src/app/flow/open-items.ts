/** Which items of a flow are open, remembered per flow on this device. */
const key = (flowId: string) => `flow-open:${flowId}`;

// Storage can be unavailable (private windows, blocked site data); then the
// open items last as long as the page.
export function readOpenItems(flowId: string): ReadonlySet<string> {
  try {
    const stored: unknown = JSON.parse(localStorage.getItem(key(flowId)) ?? '[]');
    return new Set(Array.isArray(stored) ? stored.filter(id => typeof id === 'string') : []);
  } catch {
    return new Set();
  }
}

export function storeOpenItems(flowId: string, open: ReadonlySet<string>): void {
  try {
    if (open.size) {
      localStorage.setItem(key(flowId), JSON.stringify([...open]));
    } else {
      localStorage.removeItem(key(flowId));
    }
  } catch {
    // A convenience only.
  }
}
