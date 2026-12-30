import type { Project } from './models/project';

export interface ProjectProgress {
  current: number;
  required: number;
  /** 0 to 100. */
  percent: number;
  done: boolean;
}

/** A project is done when every one of its checks has its points; without any points to gather it is still open. */
export function projectProgress({ requirements }: Pick<Project, 'requirements'>): ProjectProgress {
  const current = requirements.reduce((sum, requirement) => sum + requirement.currentPoints, 0);
  const required = requirements.reduce((sum, requirement) => sum + requirement.requiredPoints, 0);
  const percent = required > 0 ? Math.round(current / required * 100) : 0;
  return {
    current,
    required,
    // Rounding must not show 100 before all points are there.
    percent: Math.min(current < required ? 99 : 100, percent),
    done: required > 0 && requirements.every(requirement => requirement.currentPoints >= requirement.requiredPoints),
  };
}
