import type { AuthUser } from '../auth/models/auth-user';
import { LOOKUP_LABELS, lookupKey, type LookupRef } from '../core/models/lookup';
import type { MentionTarget } from '../core/services/mention.service';
import { entityIdOf, nextFlow } from '../flow/flow-choice';
import type { Flow } from '../flow/models';
import { visibleName } from '../people/person-access';

export type SessionItemType = 'quest' | 'place' | 'person' | 'note';

export interface SessionGroup {
  type: SessionItemType;
  label: string;
  items: LookupRef[];
}

export interface OverviewSession {
  kind: 'last' | 'next';
  flow: Flow;
  groups: SessionGroup[];
}

const ORDER: SessionItemType[] = ['quest', 'place', 'person', 'note'];

/**
 * The Sessions block on the Übersicht: the newest session before today for
 * everyone (RLS decides which a player gets), and the next one for a GM. Items
 * only as far as the viewer can see them: a shared session's item rows are all
 * readable, their entities are not.
 */
export function overviewSessions(flows: Flow[], targets: MentionTarget[] | null, viewer: AuthUser | null, now: Date): OverviewSession[] {
  if (!viewer) return [];
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const last = flows.filter(flow => flow.date.getTime() < today)
    .reduce<Flow | null>((newest, flow) => !newest || flow.date > newest.date ? flow : newest, null);
  const next = viewer.isGM ? nextFlow(flows, now) : null;

  const visible = new Map((targets ?? []).map(target => [lookupKey({ type: target.entityType, id: target.entityId }), target]));
  const session = (kind: OverviewSession['kind'], flow: Flow): OverviewSession => ({
    kind,
    flow,
    groups: ORDER.flatMap(type => {
      // Older sessions may hold an entry twice; it is listed once.
      const ids = [...new Set(flow.items.filter(item => item.type === type).map(entityIdOf))];
      const items = ids.flatMap((id): LookupRef[] => {
        const target = visible.get(lookupKey({ type, id }));
        if (!target) return [];
        const name = type === 'person' ? visibleName(viewer, { name: target.name, owner: target.owner }) : target.name;
        return [{ type, id, name }];
      });
      return items.length ? [{ type, label: LOOKUP_LABELS[type].many, items }] : [];
    }),
  });

  // A GM prepares the next one, so it comes first.
  return [...(next ? [session('next', next)] : []), ...(last ? [session('last', last)] : [])];
}
