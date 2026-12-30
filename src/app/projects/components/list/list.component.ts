import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';

import { AuthService } from '../../../core/services/auth.service';
import { NavigationService } from '../../../core/services/navigation.service';
import { PopoverService } from '../../../core/services/popover.service';
import { EditedItems } from '../../../shared/utils/edited-items';
import { matchesFilterQuery, parseFilterQuery } from '../../../shared/utils/filter-query';
import { readSetting, storeSetting } from '../../../shared/utils/stored-setting';
import type { Project } from '../../models/project';
import { projectProgress } from '../../progress';
import { ProjectService } from '../../services/project.service';
import { EditProjectComponent } from '../edit-project/edit-project.component';

const FILTER = 'projects-filter';

/** Projekte: the open ones, and below them the finished ones on demand. */
@Component({
  selector: 'app-list',
  templateUrl: './list.component.html',
  styleUrl: './list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class ListComponent {
  private readonly projectService = inject(ProjectService);
  private readonly popover = inject(PopoverService);
  private readonly user = toSignal(inject(AuthService).user$, { initialValue: null });

  protected readonly edited = new EditedItems<Project>();
  private readonly live = toSignal(this.projectService.getProjects(), { initialValue: [] as Project[] });
  private readonly projects = computed(() => this.edited.hold(this.live()));
  protected readonly filter = signal(readSetting(FILTER));
  protected readonly showCompleted = signal(false);

  private readonly matching = computed(() => {
    const query = parseFilterQuery(this.filter());
    return this.projects().filter(project => this.edited.has(project.id) || matchesFilterQuery(query, [
      project.name,
      project.interval,
      project.benefit,
      ...project.requirements.map(requirement => requirement.skill),
      ...project.milestones.map(milestone => milestone.description),
    ]));
  });
  protected readonly groups = computed(() => {
    const finished = this.matching().filter(project => projectProgress(project).done);
    return [
      { label: '', items: this.matching().filter(project => !finished.includes(project)) },
      { label: 'Abgeschlossen', items: finished.filter(project => this.showCompleted() || this.edited.has(project.id)) },
    ].filter(group => group.items.length);
  });
  protected readonly emptyText = computed(() => {
    if (!this.projectService.loaded()) return 'Lädt …';
    if (!this.projects().length) return 'Noch keine Projekte.';
    return this.matching().length ? 'Hier sind nur abgeschlossene Projekte.' : 'Kein Projekt passt zum Filter.';
  });

  constructor() {
    inject(NavigationService).setPageLabel('Projekte');
  }

  protected canEdit(project: Project): boolean {
    const user = this.user();
    return !!user && (user.isGM || user.id === project.owner);
  }

  setFilter(text: string): void {
    this.filter.set(text);
    storeSetting(FILTER, text);
  }

  add(): void {
    this.popover.showPopover('Neues Projekt', EditProjectComponent, {});
  }
}
