import { Injectable, inject, signal } from '@angular/core';
import { INT4_MAX } from '../../shared/utils/int4';
import { BehaviorSubject, Observable } from 'rxjs';
import { map } from 'rxjs/operators';

import { ApiService } from '../../core/services/api.service';
import { Project } from '../models/project';
import { UtilService } from '../../core/services/util.service';
import { ProjectRequirement } from '../models/project-requirement';
import { ProjectMilestone } from '../models/project-milestone';
import { RealtimeService } from '../../core/services/supabase-realtime.service';



@Injectable({
  providedIn: 'root'
})
export class ProjectService {
  private api = inject(ApiService);
  private realtime = inject(RealtimeService);

  static readonly collection = 'projects';
  private projects$: BehaviorSubject<Project[]>;
  private readonly projectsLoaded = signal(false);
  /** They have arrived once; before, an empty list says nothing. */
  readonly loaded = this.projectsLoaded.asReadonly();



  getProjects(): Observable<Project[]> {
    if (!this.projects$) {
      this.projects$ = new BehaviorSubject<Project[]>([]);
      this.realtime.watch<any>(
        'projects',
        // Without an explicit order Postgres returns rows as they lie on disk,
        // and an UPDATE writes a new row version, so an edited project would
        // jump to the end of the list.
        query => query
          .select('*, project_milestones(*), project_requirements(*)')
          .order('created_at', { ascending: true })
          .order('id', { ascending: true }),
        'projects',
        ['project_milestones', 'project_requirements'],
      ).pipe(
        map(rows => this.transformProjects(rows))
      ).subscribe((projects: Project[]) => {
        this.projects$.next(projects);
        this.projectsLoaded.set(true);
      });
    }
    return this.projects$;
  }


  /**
   * Creates (no id) or updates a project together with its milestones and
   * requirements. save_project() (migration 017) does it in one transaction, so
   * a refused or failed save changes nothing, and saves of the same project
   * run one after the other. A list left undefined is not touched.
   */
  async store(project: Partial<Project>, projectId?: string): Promise<{ success: boolean; id?: string }> {
    const { data, error } = await this.api.rpc('save_project', {
      p_id: projectId ?? null,
      p_project: { name: project.name, benefit: project.benefit, interval: project.interval },
      p_milestones: project.milestones?.map((m) => ({
        description: m.description,
        required_points: m.requiredPoints,
      })) ?? null,
      p_requirements: project.requirements?.map((r) => ({
        skill: r.skill,
        current_points: r.currentPoints,
        required_points: r.requiredPoints,
        threshold: r.threshold,
      })) ?? null,
    });
    if (error) {
      console.error(error);
      return { success: false };
    }
    return { success: true, id: data };
  }


  /**
   * Adds to the points of one requirement, never below 0. The update only goes
   * through on the points just read, so of two entries at once the later one
   * tries again instead of overwriting the first. RLS turns a forbidden update
   * into one that changes no row, so that ends as a failure too.
   */
  async addPoints(requirementId: string, points: number): Promise<boolean> {
    for (let attempt = 0; attempt < 5; attempt++) {
      const read = await this.api.from('project_requirements').select('current_points').eq('id', requirementId);
      if (read.error) console.error(read.error);
      if (read.error || !read.data?.length) return false;

      const current = read.data[0].current_points;
      const { data, error } = await this.api.from('project_requirements')
        .update({ current_points: Math.min(INT4_MAX, Math.max(0, current + points)) })
        .eq('id', requirementId)
        .eq('current_points', current)
        .select('id');
      if (error) console.error(error);
      if (error) return false;
      if (data?.length) return true;
    }
    return false;
  }


  /** A Patzer costs the project all points of all its requirements (house rule). */
  async resetPoints(projectId: string): Promise<boolean> {
    const { data, error } = await this.api.from('project_requirements')
      .update({ current_points: 0 })
      .eq('project_id', projectId)
      .select('id');
    if (error) console.error(error);
    return !error && !!data?.length;
  }


  /** The points of a project's requirements as they are now; null when they cannot be read. */
  async getPoints(projectId: string): Promise<{ id: string; skill: string; currentPoints: number }[] | null> {
    const { data, error } = await this.api.from('project_requirements')
      .select('id, skill, current_points')
      .eq('project_id', projectId);
    if (error) console.error(error);
    return error ? null : (data ?? []).map((row: any) => ({ id: row.id, skill: row.skill, currentPoints: row.current_points }));
  }


  private transformProjects(rows: any[]): Project[] {
    return rows.map(row => {
      const milestones: ProjectMilestone[] = (row.project_milestones || [])
        .sort(UtilService.orderByRequiredPoints)
        .map((m: any) => ({
          id: m.id,
          description: m.description,
          requiredPoints: m.required_points,
        }));

      const requirements: ProjectRequirement[] = (row.project_requirements || [])
        .sort(UtilService.orderBySkill)
        .map((r: any) => ({
          id: r.id,
          skill: r.skill,
          currentPoints: r.current_points,
          requiredPoints: r.required_points,
          threshold: r.threshold,
        }));

      return {
        access: [],
        benefit: row.benefit,
        collection: ProjectService.collection,
        id: row.id,
        interval: row.interval,
        milestones,
        name: row.name,
        owner: row.owner_id,
        requirements,
      };
    });
  }
}
