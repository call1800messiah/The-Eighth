import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

import type { Flow } from '../../models';
import { entityIdOf, nextFlow } from '../../flow-choice';
import { FlowService } from '../../services/flow.service';
import { LOOKUP_LABELS, lookupKey } from '../../../core/models/lookup';
import { AuthService } from '../../../core/services/auth.service';
import { LiveSessionService } from '../../../core/services/live-session.service';
import { MentionService } from '../../../core/services/mention.service';
import { ToastService } from '../../../core/services/toast.service';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';
import { StoryBeatService } from '../../../story-beats/services/story-beat.service';

const FILTER_KEY = 'flows-filter';
const COUNTED = ['person', 'quest', 'place', 'note'] as const;

interface SessionRow {
  flow: Flow;
  counts: { type: string; text: string }[];
}

interface SessionGroup {
  label: string;
  rows: SessionRow[];
}

/** Every session: the next one as a card, all others as rows, newest first. */
@Component({
  selector: 'app-flow-list',
  templateUrl: './flow-list.component.html',
  styleUrl: './flow-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class FlowListComponent {
  private readonly flowService = inject(FlowService);
  private readonly beats = inject(StoryBeatService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);

  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  protected readonly isGM = computed(() => !!this.user()?.isGM);
  protected readonly live = inject(LiveSessionService).live;
  protected readonly loaded = this.flowService.loaded;
  protected readonly flows = toSignal(this.flowService.getFlows(), { initialValue: [] as Flow[] });
  private readonly targets = toSignal(inject(MentionService).getTargets(), { initialValue: null });

  readonly filter = signal(localStorage.getItem(FILTER_KEY) ?? '');
  protected readonly creating = signal(false);
  protected readonly starting = signal(false);

  private readonly matching = computed(() => {
    const query = parseFilterQuery(this.filter());
    return this.flows().filter(flow => matchesFilterQuery(query, [flow.title, flow.date.toLocaleDateString('de-DE')]));
  });
  protected readonly found = computed(() => this.matching().length > 0);
  // Chosen among all sessions: a filter must not make a later one "the next".
  private readonly nextId = computed(() => nextFlow(this.flows(), new Date())?.id ?? null);
  protected readonly next = computed(() => {
    const flow = this.matching().find(item => item.id === this.nextId());
    return flow ? this.row(flow) : null;
  });
  readonly groups = computed<SessionGroup[]>(() => {
    const nextDate = this.flows().find(flow => flow.id === this.nextId())?.date;
    const groups = new Map<string, SessionRow[]>();
    for (const flow of [...this.matching()].sort((a, b) => b.date.getTime() - a.date.getTime())) {
      if (flow.id === this.nextId()) continue;
      const label = nextDate && flow.date >= nextDate ? 'Geplant' : String(flow.date.getFullYear());
      groups.set(label, [...(groups.get(label) ?? []), this.row(flow)]);
    }
    return [...groups].map(([label, rows]) => ({ label, rows }));
  });

  setFilter(text: string): void {
    localStorage.setItem(FILTER_KEY, text);
    this.filter.set(text);
  }

  openFlow(id: string): void {
    void this.router.navigate(['/flow', id]);
  }

  async start(flow: Flow): Promise<void> {
    if (this.starting()) return;
    this.starting.set(true);
    const started = await this.beats.startSession(flow.id);
    this.starting.set(false);
    if (started) {
      this.openFlow(flow.id);
    } else {
      this.toast.show('Die Session konnte nicht gestartet werden.');
    }
  }

  /**
   * Counts only what the viewer can see: a player's higher total would tell
   * them how much is hidden. Nothing is shown until that is known.
   */
  private row(flow: Flow): SessionRow {
    const targets = this.targets();
    if (!targets) return { flow, counts: [] };
    const visible = this.visible();
    const items = flow.items.filter(item => visible.has(lookupKey({ type: item.type, id: entityIdOf(item) })));
    const counts = COUNTED.flatMap(type => {
      const count = items.filter(item => item.type === type).length;
      return count ? [{ type, text: `${count} ${LOOKUP_LABELS[type][count === 1 ? 'one' : 'many']}` }] : [];
    });
    return { flow, counts };
  }

  private readonly visible = computed(() => new Set(
    (this.targets() ?? []).map(target => lookupKey({ type: target.entityType, id: target.entityId })),
  ));
}
