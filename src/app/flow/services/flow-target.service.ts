import { Injectable, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { of } from 'rxjs';
import { distinctUntilChanged, filter, map, switchMap } from 'rxjs/operators';

import { AuthService } from '../../core/services/auth.service';
import { LiveSessionService } from '../../core/services/live-session.service';
import { ToastService } from '../../core/services/toast.service';
import { LookupRef, LookupType, lookupKey } from '../../core/models/lookup';
import type { Flow } from '../models/flow';
import type { FlowItem } from '../models/flow-item';
import { FlowTarget, chooseTarget, entityIdOf } from '../flow-choice';
import { FlowService } from './flow.service';

const FLOW_TYPES: readonly LookupType[] = ['person', 'place', 'quest', 'note'];

function toItem(ref: LookupRef): Partial<FlowItem> {
  switch (ref.type) {
    case 'person': return { type: 'person', personId: ref.id };
    case 'place': return { type: 'place', placeId: ref.id };
    case 'quest': return { type: 'quest', questId: ref.id };
    default: return { type: 'note', noteId: ref.id };
  }
}

export function flowLabel(flow: Pick<Flow, 'title' | 'date'>): string {
  return flow.title || flow.date.toLocaleDateString('de-DE');
}

/** "In den Ablauf" from the lookup panel: which flow it means, and adding to it. GMs only. */
@Injectable({ providedIn: 'root' })
export class FlowTargetService {
  private readonly flowService = inject(FlowService);
  private readonly live = inject(LiveSessionService).live;
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  private readonly flows = toSignal(inject(AuthService).user$.pipe(
    map(user => !!user?.isGM),
    distinctUntilChanged(),
    switchMap(isGM => isGM ? this.flowService.getFlows() : of([] as Flow[])),
  ), { initialValue: [] as Flow[] });
  private readonly url = toSignal(this.router.events.pipe(
    filter((event): event is NavigationEnd => event instanceof NavigationEnd),
    map(event => event.urlAfterRedirects),
  ), { initialValue: this.router.url });

  readonly target = computed(() => chooseTarget(this.flows(), this.url(), this.live()?.flowId ?? null, new Date()));
  private readonly present = computed(() => new Set(
    (this.target()?.flow.items ?? []).map(item => lookupKey({ type: item.type, id: entityIdOf(item) })),
  ));
  /** Adds run one after the other, so quick ones neither collide nor get lost. */
  private queue: Promise<void> = Promise.resolve();

  /** Whether the viewer can add this kind of entry at all. */
  canAdd(ref: LookupRef): boolean {
    return !!this.target() && FLOW_TYPES.includes(ref.type);
  }

  contains(ref: LookupRef): boolean {
    return this.present().has(lookupKey(ref));
  }

  /** Adds an entry at the end of the target flow, once; tells the GM how it went. */
  async add(ref: LookupRef): Promise<void> {
    const target = this.target();
    if (!target) return;
    if (!FLOW_TYPES.includes(ref.type)) {
      this.toast.show('Gegner und Regeln können nicht in den Ablauf.');
      return;
    }
    const added = this.queue.then(() => this.addTo(target, ref));
    this.queue = added.catch(() => {});
    return added;
  }

  private async addTo({ flow, onScreen }: FlowTarget, ref: LookupRef): Promise<void> {
    const item = toItem(ref);
    const present = await this.flowService.hasItem(flow.id, item);
    if (present) {
      this.toast.show(`„${ref.name}“ steht schon im Ablauf.`);
    } else if (present === null || !await this.flowService.addItem(flow.id, item)) {
      this.toast.show(`„${ref.name}“ konnte nicht in den Ablauf.`);
    } else if (onScreen) {
      this.toast.show(`„${ref.name}“ steht jetzt am Ende des Ablaufs.`);
    } else {
      this.toast.show(`„${ref.name}“ steht jetzt im Ablauf von „${flowLabel(flow)}“.`,
        { link: { label: 'Ablauf öffnen', url: `/flow/${flow.id}` } });
    }
  }
}
