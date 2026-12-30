import { Component, EventEmitter, Input, OnDestroy, OnInit, Output, ChangeDetectionStrategy, inject, signal } from '@angular/core';
import { UntypedFormControl, UntypedFormGroup, Validators } from '@angular/forms';
import { Subscription } from 'rxjs';

import { ProjectService } from '../../services/project.service';
import { AuthService } from '../../../core/services/auth.service';
import { Project } from '../../models/project';
import { ProjectRequirement } from '../../models/project-requirement';
import { ProjectMilestone } from '../../models/project-milestone';
import { ConfigService } from '../../../core/services/config.service';
import { int4 } from '../../../shared/utils/int4';


let count = 0;

/** A project's fields: on its card, or in the panel for a new one. */
@Component({
  selector: 'app-edit-project',
  templateUrl: './edit-project.component.html',
  styleUrl: './edit-project.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  standalone: false
})
export class EditProjectComponent implements OnInit, OnDestroy {
  private projectService = inject(ProjectService);
  private auth = inject(AuthService);

  @Input() props: Project;
  @Output() dismissPopover = new EventEmitter<boolean>();
  /** Several projects can be open at once, so their field ids must differ. */
  protected readonly uid = `project-${++count}`;
  readonly error = signal<string | null>(null);
  readonly saving = signal(false);
  milestones: ProjectMilestone[];
  projectForm = new UntypedFormGroup({
    benefit: new UntypedFormControl('', Validators.required),
    interval: new UntypedFormControl('', Validators.required),
    name: new UntypedFormControl('', Validators.required),
  });
  requirements: ProjectRequirement[];
  userID: string;
  private subscription = new Subscription();

  constructor() {
    this.subscription.add(
      this.auth.user$.subscribe((user) => {
        this.userID = user.id;
      })
    );
  }

  ngOnInit(): void {
    if (this.props?.id) {
      const project = this.props as Project;
      this.milestones = [...this.props.milestones];
      this.requirements = [...this.props.requirements];
      this.projectForm.patchValue(project);
      this.requirements.forEach((requirement) => this.addRequirementControls(requirement));
      this.milestones.forEach((milestone) => this.addMilestoneControls(milestone));
    } else {
      this.milestones = [];
      this.requirements = [];
    }
  }

  ngOnDestroy() {
    this.subscription.unsubscribe();
  }



  addMilestone() {
    const milestone = {
      id: ConfigService.nanoid(),
      description: '',
      requiredPoints: 1
    };
    this.milestones.push(milestone);
    this.addMilestoneControls(milestone);
  }


  addRequirement() {
    const requirement = {
      id: ConfigService.nanoid(),
      skill: '',
      currentPoints: 0,
      requiredPoints: 0,
      threshold: 0
    };
    this.requirements.push(requirement);
    this.addRequirementControls(requirement);
  }


  removeMilestone(milestone: ProjectMilestone) {
    const index = this.milestones.findIndex((mile) => mile.id === milestone.id);
    if (index !== -1) {
      this.milestones.splice(index, 1);
      this.projectForm.removeControl(`mile-${milestone.id}-desc`);
      this.projectForm.removeControl(`mile-${milestone.id}-req`);
    }
  }


  removeRequirement(requirement: ProjectRequirement) {
    const index = this.requirements.findIndex((req) => req.id === requirement.id);
    if (index !== -1) {
      this.requirements.splice(index, 1);
      this.projectForm.removeControl(`req-${requirement.id}-skill`);
      this.projectForm.removeControl(`req-${requirement.id}-cur`);
      this.projectForm.removeControl(`req-${requirement.id}-req`);
      this.projectForm.removeControl(`req-${requirement.id}-thr`);
    }
  }


  async save() {
    if (this.projectForm.invalid || this.saving()) {
      return;
    }
    this.error.set(null);
    this.saving.set(true);
    const points = await this.livePoints();
    if (!points) {
      this.saving.set(false);
      this.error.set('Das Projekt wurde nicht gespeichert.');
      return;
    }
    const value = this.projectForm.value;
    const project: Partial<Project> = {
      name: value.name,
      benefit: value.benefit,
      interval: value.interval,
      milestones: this.milestones.map((milestone) => ({
        id: milestone.id,
        description: value[`mile-${milestone.id}-desc`],
        requiredPoints: value[`mile-${milestone.id}-req`],
      })),
      requirements: this.requirements.map((requirement) => ({
        id: requirement.id,
        skill: value[`req-${requirement.id}-skill`],
        currentPoints: points.get(requirement.id) ?? value[`req-${requirement.id}-cur`],
        requiredPoints: value[`req-${requirement.id}-req`],
        threshold: value[`req-${requirement.id}-thr`],
      })),
    };
    if (this.props?.id) {
      project.owner = this.props.owner;
    } else {
      project.owner = this.userID;
    }
    const result = await this.projectService.store(project, this.props?.id);
    this.saving.set(false);
    if (result.success) {
      this.dismissPopover.emit(true);
    } else {
      this.error.set('Das Projekt wurde nicht gespeichert.');
    }
  }


  /**
   * The points as stored now, of every requirement whose points were not
   * changed here: "+ TaP*" may have added some since the form was opened, and
   * saving writes them all. Saving also gives requirements new ids, so one
   * that was saved elsewhere is found by its skill. Null when unreadable.
   */
  private async livePoints(): Promise<Map<string, number> | null> {
    const untouched = this.requirements.filter(({ id }) =>
      this.props?.requirements?.some(own => own.id === id) && this.projectForm.get(`req-${id}-cur`).pristine);
    if (!this.props?.id || !untouched.length) return new Map();
    const stored = await this.projectService.getPoints(this.props.id);
    if (!stored) return null;
    const points = new Map<string, number>();
    for (const { id, skill } of untouched) {
      const live = stored.find(row => row.id === id) ?? stored.find(row => row.skill === skill);
      if (live) points.set(id, live.currentPoints);
    }
    return points;
  }


  // The point columns are int4 and NOT NULL. A milestone's description may be
  // NULL in the database, but the form has always asked for one.
  private addMilestoneControls(milestone: ProjectMilestone) {
    this.projectForm.addControl(`mile-${milestone.id}-desc`, new UntypedFormControl(milestone.description, Validators.required));
    this.projectForm.addControl(`mile-${milestone.id}-req`, new UntypedFormControl(milestone.requiredPoints, int4(1)));
  }


  private addRequirementControls(requirement: ProjectRequirement) {
    this.projectForm.addControl(`req-${requirement.id}-skill`, new UntypedFormControl(requirement.skill, Validators.required));
    this.projectForm.addControl(`req-${requirement.id}-cur`, new UntypedFormControl(requirement.currentPoints, int4(0)));
    this.projectForm.addControl(`req-${requirement.id}-req`, new UntypedFormControl(requirement.requiredPoints, int4(0)));
    this.projectForm.addControl(`req-${requirement.id}-thr`, new UntypedFormControl(requirement.threshold, int4()));
  }
}
