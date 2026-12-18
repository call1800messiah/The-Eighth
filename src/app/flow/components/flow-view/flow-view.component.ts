import { Component, OnDestroy, OnInit, ChangeDetectionStrategy, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { BehaviorSubject, combineLatest, Observable, Subscription } from 'rxjs';
import { map, take } from 'rxjs/operators';
import { CdkDragDrop, moveItemInArray } from '@angular/cdk/drag-drop';
import { faPlus, faStickyNote, faEdit } from '@fortawesome/free-solid-svg-icons';

import type { EnrichedFlowItem, Flow } from '../../models';
import { FlowService } from '../../services/flow.service';
import { PopoverService } from '../../../core/services/popover.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { AddFlowItemComponent } from '../add-flow-item/add-flow-item.component';
import { EditNoteComponent } from '../../../notes/components/edit-note/edit-note.component';
import { EditFlowComponent } from '../edit-flow/edit-flow.component';
import { AuthService } from '../../../core/services/auth.service';
import { AuthUser } from '../../../auth/models/auth-user';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';

@Component({
  selector: 'app-flow-view',
  templateUrl: './flow-view.component.html',
  styleUrls: ['./flow-view.component.scss'],
  changeDetection: ChangeDetectionStrategy.Eager,
  standalone: false
})
export class FlowViewComponent implements OnInit, OnDestroy {
  private auth = inject(AuthService);
  private flowService = inject(FlowService);
  private popover = inject(PopoverService);
  private navigation = inject(NavigationService);
  private route = inject(ActivatedRoute);

  faPlus = faPlus;
  faStickyNote = faStickyNote;
  faEdit = faEdit;

  flowId: string;
  flow$: Observable<Flow | null>;
  enrichedFlowItems$: Observable<EnrichedFlowItem[]>;
  filteredFlowItems$: Observable<EnrichedFlowItem[]>;
  filterText$: BehaviorSubject<string>;
  initialFilterText: string;
  loading = true;
  error: string | null = null;

  private subscription = new Subscription();

  // Read at call time: the GM role arrives after the session user.
  get user(): AuthUser {
    return this.auth.user;
  }

  // Only GMs edit a session, and only an unfiltered list has a meaningful order.
  get canReorder(): boolean {
    return !!this.user?.isGM && this.filterText$.value === '';
  }

  constructor() {
    this.initialFilterText = localStorage.getItem('flow-view-filter') || '';
    this.filterText$ = new BehaviorSubject<string>(this.initialFilterText);
  }

  ngOnInit(): void {
    // Get flowId from route params
    this.subscription.add(
      this.route.paramMap.subscribe(params => {
        const id = params.get('id');
        if (id) {
          this.flowId = id;
          this.loadFlow();
        } else {
          this.error = 'Keine Flow-ID angegeben';
          this.loading = false;
        }
      })
    );
  }

  ngOnDestroy(): void {
    this.subscription.unsubscribe();
  }

  private loadFlow(): void {
    this.flow$ = this.flowService.getFlowById(this.flowId);
    this.enrichedFlowItems$ = this.flowService.getEnrichedFlowItems(this.flowId);

    // Setup filtered observable
    this.filteredFlowItems$ = combineLatest([
      this.enrichedFlowItems$,
      this.filterText$
    ]).pipe(
      map(([items, filterText]) => this.filterItems(items, filterText))
    );

    // Update page label with flow date/title
    this.subscription.add(
      this.flow$.subscribe(flow => {
        if (flow) {
          const label = flow.title
            ? `${flow.title} (${flow.date.toLocaleDateString('de-DE')})`
            : flow.date.toLocaleDateString('de-DE', {
                year: 'numeric',
                month: 'long',
                day: 'numeric'
              });
          this.navigation.setPageLabel(label, '/flow');
          this.error = null;
          this.loading = false;
        } else {
          this.error = 'Flow nicht gefunden';
          this.loading = false;
        }
      })
    );
  }

  onDrop(event: CdkDragDrop<EnrichedFlowItem[]>): void {
    if (!this.canReorder) {
      return;
    }
    const items = [...(event.container.data || [])];
    moveItemInArray(items, event.previousIndex, event.currentIndex);

    // Persist the new order
    this.flowService.reorderItems(this.flowId, items).then(success => {
      if (!success) {
        console.error('Failed to reorder items');
      }
    });
  }

  showAddItemModal(): void {
    this.popover.showPopover('Element hinzufügen', AddFlowItemComponent, {
      flowId: this.flowId
    });
  }

  showAddNoteModal(): void {
    this.popover.showPopover('Notiz hinzufügen', EditNoteComponent, {
      onSave: async (note) => {
        // Automatically add the newly created note to the flow
        await this.flowService.addItem(this.flowId, { type: 'note', noteId: note.id });
      }
    });
  }

  showEditFlowModal(): void {
    this.subscription.add(
      this.flow$.pipe(take(1)).subscribe(flow => {
        if (flow) {
          this.popover.showPopover('Session bearbeiten', EditFlowComponent, flow);
        }
      })
    );
  }

  removeItem(itemId: string): void {
    this.flowService.removeItem(this.flowId, itemId).then(success => {
      if (!success) {
        console.error('Failed to remove item');
      }
    });
  }

  onFilterChanged(text: string): void {
    localStorage.setItem('flow-view-filter', text);
    this.filterText$.next(text);
  }

  private filterItems(items: EnrichedFlowItem[], filterText: string): EnrichedFlowItem[] {
    const query = parseFilterQuery(filterText);
    if (query.length === 0) {
      return items;
    }

    // An item whose entity is gone or hidden has nothing to match, so it
    // is left out whenever a filter is set, even one that only excludes.
    return items.filter(item => {
      const entity = (item as any).entity;
      return !!entity && matchesFilterQuery(query, [entity.name, entity.title, entity.description, entity.content]);
    });
  }
}
