import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, effect, inject, linkedSignal,
  output, untracked, viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import { LOOKUP_LABELS, LookupRef, lookupKey, lookupRoute } from '../../models/lookup';
import { AuthService } from '../../services/auth.service';
import { LookupService } from '../../services/lookup.service';
import { LookupHit, LookupItem, markWords, onlyType, searchLookup, searchWords } from '../../services/lookup-search';
import { MentionService } from '../../services/mention.service';
import { PanelService } from '../../services/panel.service';
import { FlowTargetService, flowLabel } from '../../../flow/services/flow-target.service';
import { canSee, visibleName } from '../../../people/person-access';
import { PeopleService } from '../../../people/services/people.service';
import { RULE_TYPE_LABELS } from '../../../rules/components/rule-card/rule-card.component';
import { RulesService } from '../../../rules/services/rules.service';
import { parseFilterQuery } from '../../../shared/utils/filter-query';
import { isPlainClick } from '../../../shared/utils/plain-click';

/**
 * Suche in the right panel: finds entries of every type, opens them beside
 * the page with a trail back, and adds them to the session flow.
 * docs/design/README.md, "Lookup panel".
 */
@Component({
  selector: 'app-lookup-panel',
  templateUrl: './lookup-panel.component.html',
  styleUrl: './lookup-panel.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
})
export class LookupPanelComponent {
  protected readonly lookup = inject(LookupService);
  protected readonly flow = inject(FlowTargetService);
  private readonly panel = inject(PanelService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly injector = inject(Injector);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });
  private readonly people = toSignal(inject(PeopleService).getPeople(), { initialValue: [] });
  private readonly targets = toSignal(inject(MentionService).getTargets(), { initialValue: [] });
  private readonly rules = toSignal(inject(RulesService).getDynamicRules(), { initialValue: [] });

  readonly closed = output<void>();

  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly backButton = viewChild<ElementRef<HTMLButtonElement>>('backButton');

  protected readonly labels = LOOKUP_LABELS;
  protected readonly route = lookupRoute;

  private readonly items = computed<LookupItem[]>(() => {
    const user = this.user();
    return [
      // People from their service: it knows what of a person the viewer may see.
      ...this.people().map((person): LookupItem => ({
        type: 'person', id: person.id, name: visibleName(user, person), imageUrl: person.imageThumb,
        detail: [canSee(user, person, 'viewTitle') && person.title, person.profession].filter(Boolean).join(' · '),
      })),
      ...this.targets().filter(target => target.entityType !== 'person').map((target): LookupItem => ({
        type: target.entityType, id: target.entityId, name: target.name, text: target.searchText,
      })),
      ...this.rules().map((rule): LookupItem => ({
        type: 'rule', id: rule.id, name: rule.name, detail: RULE_TYPE_LABELS[rule.type],
      })),
    ];
  });
  private readonly names = computed(() => new Map(this.items().map(item => [lookupKey(item), item.name])));

  private readonly found = computed(() => searchLookup(this.items(), this.lookup.query()));
  protected readonly total = computed(() => this.found().reduce((sum, group) => sum + group.hits.length, 0));
  protected readonly chips = computed(() => this.found().map(group => group.type));
  /** The chosen chip, as long as its type has hits. */
  protected readonly chip = computed(() => {
    const chip = this.lookup.chip();
    return chip && this.chips().includes(chip) ? chip : null;
  });
  protected readonly groups = computed(() => onlyType(this.found(), this.chip()));
  private readonly hits = computed(() => this.groups().flatMap(group => group.hits));
  /** The first hit again whenever the list is another one. */
  private readonly picked = linkedSignal({
    source: () => `${this.chip()}|${this.lookup.query()}`,
    computation: () => 0,
  });
  protected readonly selected = computed(() => Math.min(this.picked(), this.hits().length - 1));
  protected readonly words = computed(() => searchWords(parseFilterQuery(this.lookup.query())));
  protected readonly marked = markWords;

  protected readonly entry = computed(() => {
    const current = this.lookup.current();
    return current && { ...current, name: this.nameOf(current) };
  });
  protected readonly trail = computed(() => this.lookup.trail().map(step => this.nameOf(step)));
  protected readonly targetName = computed(() => {
    const target = this.flow.target();
    return target && !target.onScreen ? flowLabel(target.flow) : null;
  });

  constructor() {
    let first = true;
    effect(() => {
      const entry = this.lookup.current();
      this.lookup.focusRequests();
      // Opened from the page, an entry leaves the focus there; walking inside
      // the panel, the clicked link is about to go, so the focus moves along.
      const inside = this.host.contains(document.activeElement);
      const opened = first;
      first = false;
      if (entry && !inside) return;
      untracked(() => afterNextRender(() => {
        if (entry) {
          this.backButton()?.nativeElement.focus({ preventScroll: true });
        } else {
          const field = this.field()?.nativeElement;
          field?.focus({ preventScroll: true });
          if (opened || !inside) field?.select();
        }
      }, { injector: this.injector }));
    });
  }

  key(event: KeyboardEvent): void {
    const hit = this.hits()[this.selected()];
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault();
        this.move(event.key === 'ArrowDown' ? 1 : -1);
        break;
      case 'Enter':
        event.preventDefault();
        if (!hit) return;
        if (event.ctrlKey || event.metaKey) {
          void this.flow.add(hit.item);
        } else {
          this.open(hit);
        }
        break;
    }
  }

  protected open({ item }: LookupHit): void {
    this.lookup.open({ type: item.type, id: item.id, name: item.name });
  }

  protected add(ref: LookupRef): void {
    void this.flow.add(ref);
  }

  protected leave(event: MouseEvent): void {
    if (isPlainClick(event)) this.panel.closeUnlessDocked();
  }

  private move(step: number): void {
    const count = this.hits().length;
    if (!count) return;
    this.picked.set((this.selected() + step + count) % count);
    afterNextRender(() => this.host.querySelector('[aria-selected=true]')?.scrollIntoView({ block: 'nearest' }),
      { injector: this.injector });
  }

  private nameOf(ref: LookupRef): string {
    return this.names().get(lookupKey(ref)) ?? ref.name;
  }
}
