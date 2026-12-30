import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';

import { ToastService } from '../../../core/services/toast.service';
import { INT4_MAX } from '../../../shared/utils/int4';
import type { Project } from '../../models/project';
import type { ProjectRequirement } from '../../models/project-requirement';
import { projectProgress } from '../../progress';
import { ProjectService } from '../../services/project.service';

/** One long-term project, edited in place. docs/design/components/ProjectCard. */
@Component({
  selector: 'app-project-summary',
  templateUrl: './project-summary.component.html',
  styleUrl: './project-summary.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false,
  host: { '[class.finished]': 'progress().done && !editing()' },
})
export class ProjectSummaryComponent {
  private readonly injector = inject(Injector);
  private readonly projects = inject(ProjectService);
  private readonly toast = inject(ToastService);

  readonly project = input.required<Project>();
  readonly canEdit = input(false);
  readonly editing = input(false);
  readonly edit = output<void>();
  readonly done = output<void>();

  /** The requirement whose points from the table are being typed in. */
  protected readonly adding = signal<string | null>(null);
  protected readonly saving = signal(false);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');

  protected readonly progress = computed(() => projectProgress(this.project()));
  protected readonly milestones = computed(() => {
    const { current, required } = this.progress();
    return this.project().milestones.map(milestone => ({
      ...milestone,
      reached: current >= milestone.requiredPoints,
      at: required > 0 ? Math.min(100, milestone.requiredPoints / required * 100) : 0,
    }));
  });

  startAdding(requirement: ProjectRequirement): void {
    this.adding.set(requirement.id);
    afterNextRender(() => this.field()?.nativeElement.focus(), { injector: this.injector });
  }

  /** Points rolled at the table; a negative number takes back a wrong entry. */
  async addPoints(requirement: ProjectRequirement, text: string): Promise<void> {
    const points = Number(text);
    if (this.saving() || !text.trim() || !Number.isInteger(points)) return;
    this.saving.set(true);
    const total = Math.min(INT4_MAX, Math.max(0, requirement.currentPoints + points));
    const saved = await this.projects.setPoints(requirement.id, total);
    this.saving.set(false);
    if (saved) this.adding.set(null);
    else this.toast.show(`Die TaP* für ${requirement.skill} wurden nicht gespeichert.`);
  }
}
