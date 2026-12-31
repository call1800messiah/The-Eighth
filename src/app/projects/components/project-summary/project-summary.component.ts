import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';

import { PanelService } from '../../../core/services/panel.service';
import { ToastService } from '../../../core/services/toast.service';
import { HeldService } from '../../../people/services/held.service';
import { CheckRollService } from '../../../shared/services/check-roll.service';
import { checkValues } from '../../../shared/ui/values/rule-rows';
import type { Project } from '../../models/project';
import type { ProjectRequirement } from '../../models/project-requirement';
import { projectProgress } from '../../progress';
import { findSkill } from '../../project-check';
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
  protected readonly held = inject(HeldService);
  private readonly panel = inject(PanelService);
  private readonly rolls = inject(CheckRollService);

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

  /**
   * Rolls the skill for the character of the Held panel, the Schwelle as
   * Erschwernis. A success adds its TaP*, a Patzer takes all of the project's points.
   */
  async roll(requirement: ProjectRequirement): Promise<void> {
    if (this.saving() || !this.held.loaded()) return;
    const person = this.panel.activeTool() === 'held' ? this.held.shown() : this.held.picked();
    if (!person) {
      this.askForCharacter();
      return;
    }
    const name = person.name.split(' ')[0];
    const skill = findSkill(person, requirement.skill);
    if (!skill) {
      this.toast.show(`${name} hat „${requirement.skill}“ nicht.`);
      return;
    }
    const values = checkValues(skill, person.attributes ?? []);
    if (!values) {
      this.toast.show(`Für ${skill.name} fehlen Eigenschaften.`);
      return;
    }
    const result = this.rolls.rollSkill(skill.name, values, skill.value ?? 0, requirement.threshold);
    if (!result || (!result.fumble && !result.points)) return;

    this.saving.set(true);
    if (result.fumble) {
      const lost = this.progress().current;
      this.toast.show(await this.projects.resetPoints(this.project().id)
        ? `Patzer von ${name}: ${this.project().name} verliert alle Punkte (${lost} TaP*).`
        : `Patzer von ${name}, aber die Punkte wurden nicht zurückgesetzt.`);
    } else {
      this.toast.show(await this.projects.addPoints(requirement.id, result.points)
        ? `${name}: +${result.points} TaP* für ${requirement.skill}.`
        : `Die ${result.points} TaP* für ${requirement.skill} wurden nicht gespeichert.`);
    }
    this.saving.set(false);
  }

  /** Whom Held shows then counts as picked, unless the user picks another. */
  private askForCharacter(): void {
    if (this.panel.activeTool() !== 'held' && !this.panel.openTool('held')) {
      this.toast.show('Erst das Formular speichern oder abbrechen.');
      return;
    }
    const shown = this.held.shown();
    if (shown) this.held.pick(shown.id);
    this.toast.show(shown ? 'Erst in Held den Charakter wählen, dann noch einmal „Probe“.' : 'Dafür fehlt dir ein Charakter in Held.');
  }

  /** Points rolled at the table; a negative number takes back a wrong entry. */
  async addPoints(requirement: ProjectRequirement, text: string): Promise<void> {
    const points = Number(text);
    if (this.saving() || !text.trim() || !Number.isInteger(points)) return;
    this.saving.set(true);
    const saved = await this.projects.addPoints(requirement.id, points);
    this.saving.set(false);
    if (saved) this.adding.set(null);
    else this.toast.show(`Die TaP* für ${requirement.skill} wurden nicht gespeichert.`);
  }
}
