import type { Flow } from './models/flow';
import type { FlowItem } from './models/flow-item';

export interface FlowTarget {
  flow: Flow;
  /** The flow is the page the GM is looking at. */
  onScreen: boolean;
}

/** The next session: the earliest dated today or later. */
export function nextFlow(flows: Flow[], now: Date): Flow | null {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return flows.filter(flow => flow.date.getTime() >= today)
    .reduce<Flow | null>((next, flow) => !next || flow.date < next.date ? flow : next, null);
}

/** Where "In den Ablauf" adds: the flow on screen, else the running session, else the next one. */
export function chooseTarget(flows: Flow[], url: string, runningId: string | null, now: Date): FlowTarget | null {
  const shownId = /^\/flow\/([^/?#]+)/.exec(url)?.[1];
  const shown = flows.find(flow => flow.id === shownId);
  if (shown) return { flow: shown, onScreen: true };
  const other = flows.find(flow => flow.id === runningId) ?? nextFlow(flows, now);
  return other ? { flow: other, onScreen: false } : null;
}

/** What a flow item stands for: the id of its person, place, quest or note. */
export function entityIdOf(item: FlowItem): string {
  switch (item.type) {
    case 'person': return item.personId;
    case 'place': return item.placeId;
    case 'quest': return item.questId;
    case 'note': return item.noteId;
  }
}
