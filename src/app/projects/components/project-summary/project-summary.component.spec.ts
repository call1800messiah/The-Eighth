import { NO_ERRORS_SCHEMA } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ToastService } from '../../../core/services/toast.service';
import { ProjectService } from '../../services/project.service';
import { ProjectSummaryComponent } from './project-summary.component';

describe('ProjectSummaryComponent', () => {
  let fixture: ComponentFixture<ProjectSummaryComponent>;
  let setPoints: jasmine.Spy;
  let toast: jasmine.SpyObj<ToastService>;
  const craft = { id: 'r1', skill: 'Mechanik', currentPoints: 50, requiredPoints: 100, threshold: 20 };
  const project = {
    id: 'p', name: 'Schiff', benefit: 'Es fliegt', interval: 'Monat', owner: 'u',
    milestones: [{ id: 'm1', description: 'Rumpf', requiredPoints: 40 }, { id: 'm2', description: 'Segel', requiredPoints: 80 }],
    requirements: [craft, { id: 'r2', skill: 'Magiekunde', currentPoints: 0, requiredPoints: 0, threshold: 8 }],
  };
  const text = () => fixture.nativeElement.textContent.replace(/\s+/g, ' ');

  beforeEach(() => {
    setPoints = jasmine.createSpy('setPoints').and.resolveTo(true);
    toast = jasmine.createSpyObj('ToastService', ['show']);
    TestBed.configureTestingModule({
      declarations: [ProjectSummaryComponent],
      providers: [{ provide: ProjectService, useValue: { setPoints } }, { provide: ToastService, useValue: toast }],
      schemas: [NO_ERRORS_SCHEMA],
    });
    fixture = TestBed.createComponent(ProjectSummaryComponent);
    fixture.componentRef.setInput('project', project);
    fixture.componentRef.setInput('canEdit', true);
    fixture.detectChanges();
  });

  it('shows points, reached milestones, thresholds and prerequisites', () => {
    expect(text()).toContain('50 von 100 TaP*');
    expect(text()).toContain('Schwelle 20');
    expect(text()).toContain('TaW 8');
    expect([...fixture.nativeElement.querySelectorAll('.milestones li')].map((li: any) => li.classList.contains('on'))).toEqual([true, false, false]);
  });

  it('adds points from the table, never below 0', async () => {
    fixture.componentInstance.startAdding(craft);
    await fixture.componentInstance.addPoints(craft, '7');
    expect(setPoints).toHaveBeenCalledWith('r1', 57);
    await fixture.componentInstance.addPoints(craft, '-80');
    expect(setPoints).toHaveBeenCalledWith('r1', 0);
    setPoints.calls.reset();
    await fixture.componentInstance.addPoints(craft, '');
    await fixture.componentInstance.addPoints(craft, '1.5');
    expect(setPoints).not.toHaveBeenCalled();
  });

  it('keeps the field open when saving fails', async () => {
    setPoints.and.resolveTo(false);
    fixture.componentInstance.startAdding(craft);
    await fixture.componentInstance.addPoints(craft, '7');
    fixture.detectChanges();
    expect(toast.show).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.add')).not.toBeNull();
  });

  it('offers no changes to someone who may not edit', () => {
    fixture.componentRef.setInput('canEdit', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });
});
