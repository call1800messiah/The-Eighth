import { NO_ERRORS_SCHEMA, signal, type WritableSignal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PanelService } from '../../../core/services/panel.service';
import { ToastService } from '../../../core/services/toast.service';
import { HeldService } from '../../../people/services/held.service';
import { CheckRollService } from '../../../shared/services/check-roll.service';
import { ProjectService } from '../../services/project.service';
import { ProjectSummaryComponent } from './project-summary.component';

describe('ProjectSummaryComponent', () => {
  let fixture: ComponentFixture<ProjectSummaryComponent>;
  let addPoints: jasmine.Spy;
  let resetPoints: jasmine.Spy;
  let rollSkill: jasmine.Spy;
  let held: { loaded: WritableSignal<boolean>; picked: jasmine.Spy; shown: jasmine.Spy; pick: jasmine.Spy };
  let panel: { activeTool: jasmine.Spy; openTool: jasmine.Spy };
  let toast: jasmine.SpyObj<ToastService>;
  const craft = { id: 'r1', skill: 'Mechanik', currentPoints: 50, requiredPoints: 100, threshold: 20 };
  const project = {
    id: 'p', name: 'Schiff', benefit: 'Es fliegt', interval: 'Monat', owner: 'u',
    milestones: [{ id: 'm1', description: 'Rumpf', requiredPoints: 40 }, { id: 'm2', description: 'Segel', requiredPoints: 80 }],
    requirements: [craft, { id: 'r2', skill: 'Magiekunde', currentPoints: 0, requiredPoints: 0, threshold: 8 }],
  };
  const katun = {
    id: 'k', name: 'Katun Sohn', skills: [{ id: 's', name: 'Mechanik', value: 12, attributeOne: 'kl', attributeTwo: 'FF', attributeThree: 'FF' }],
    attributes: [{ type: 'kl', current: 14 }, { type: 'ff', current: 15 }],
  };
  const probe = () => fixture.nativeElement.querySelector('[aria-label="Probe auf Mechanik"]') as HTMLButtonElement;
  const text = () => fixture.nativeElement.textContent.replace(/\s+/g, ' ');

  beforeEach(() => {
    addPoints = jasmine.createSpy('addPoints').and.resolveTo(true);
    resetPoints = jasmine.createSpy('resetPoints').and.resolveTo(true);
    rollSkill = jasmine.createSpy('rollSkill').and.returnValue({ success: true, fumble: false, points: 9 });
    held = {
      loaded: signal(true),
      picked: jasmine.createSpy('picked').and.returnValue(katun),
      shown: jasmine.createSpy('shown').and.returnValue(katun),
      pick: jasmine.createSpy('pick'),
    };
    panel = { activeTool: jasmine.createSpy('activeTool').and.returnValue(null), openTool: jasmine.createSpy('openTool').and.returnValue(true) };
    toast = jasmine.createSpyObj('ToastService', ['show']);
    TestBed.configureTestingModule({
      declarations: [ProjectSummaryComponent],
      providers: [{ provide: ProjectService, useValue: { addPoints, resetPoints } }, { provide: HeldService, useValue: held }, { provide: PanelService, useValue: panel },
        { provide: CheckRollService, useValue: { rollSkill } }, { provide: ToastService, useValue: toast }],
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

  it('adds points from the table, only whole numbers', async () => {
    fixture.componentInstance.startAdding(craft);
    await fixture.componentInstance.addPoints(craft, '7');
    expect(addPoints).toHaveBeenCalledWith('r1', 7);
    await fixture.componentInstance.addPoints(craft, '-80');
    expect(addPoints).toHaveBeenCalledWith('r1', -80);
    addPoints.calls.reset();
    await fixture.componentInstance.addPoints(craft, '');
    await fixture.componentInstance.addPoints(craft, '1.5');
    expect(addPoints).not.toHaveBeenCalled();
  });

  it('keeps the field open when saving fails', async () => {
    addPoints.and.resolveTo(false);
    fixture.componentInstance.startAdding(craft);
    await fixture.componentInstance.addPoints(craft, '7');
    fixture.detectChanges();
    expect(toast.show).toHaveBeenCalled();
    expect(fixture.nativeElement.querySelector('.add')).not.toBeNull();
  });

  it('keeps Escape in the field from closing the panel', () => {
    const outside = jasmine.createSpy('keydown');
    document.addEventListener('keydown', outside);
    fixture.componentInstance.startAdding(craft);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.add input').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    document.removeEventListener('keydown', outside);
    expect(fixture.nativeElement.querySelector('.add')).toBeNull();
    expect(outside).not.toHaveBeenCalled();
  });

  describe('Probe', () => {
    it('rolls for the character in Held against the Schwelle and adds the TaP*', async () => {
      probe().click();
      await fixture.whenStable();
      expect(rollSkill).toHaveBeenCalledOnceWith('Mechanik', [14, 15, 15], 12, 20);
      expect(addPoints).toHaveBeenCalledOnceWith('r1', 9);
      expect(resetPoints).not.toHaveBeenCalled();
      expect(toast.show).toHaveBeenCalledWith('Katun: +9 TaP* für Mechanik.');
    });

    it('changes nothing on a failure', async () => {
      rollSkill.and.returnValue({ success: false, fumble: false, points: 0 });
      await fixture.componentInstance.roll(craft);
      expect(addPoints).not.toHaveBeenCalled();
      expect(resetPoints).not.toHaveBeenCalled();
    });

    it('takes all points on a Patzer and says so', async () => {
      rollSkill.and.returnValue({ success: false, fumble: true, points: 0 });
      await fixture.componentInstance.roll(craft);
      expect(resetPoints).toHaveBeenCalledOnceWith('p');
      expect(addPoints).not.toHaveBeenCalled();
      expect(toast.show).toHaveBeenCalledWith('Patzer von Katun: Schiff verliert alle Punkte (50 TaP*).');
    });

    it('names the points when they could not be saved', async () => {
      addPoints.and.resolveTo(false);
      await fixture.componentInstance.roll(craft);
      expect(toast.show).toHaveBeenCalledWith('Die 9 TaP* für Mechanik wurden nicht gespeichert.');
    });

    it('asks for a character in Held when none is picked, instead of rolling', async () => {
      held.picked.and.returnValue(null);
      await fixture.componentInstance.roll(craft);
      expect(panel.openTool).toHaveBeenCalledOnceWith('held');
      expect(held.pick).toHaveBeenCalledOnceWith('k');
      expect(rollSkill).not.toHaveBeenCalled();
      expect(toast.show).toHaveBeenCalledWith(jasmine.stringContaining('Erst in Held'));
    });

    it('rolls for whom an open Held panel shows', async () => {
      held.picked.and.returnValue(null);
      panel.activeTool.and.returnValue('held');
      await fixture.componentInstance.roll(craft);
      expect(rollSkill).toHaveBeenCalled();
    });

    it('waits until people and rules are there', async () => {
      held.loaded.set(false);
      held.picked.and.returnValue(null);
      fixture.detectChanges();
      expect(probe().disabled).toBeTrue();
      await fixture.componentInstance.roll(craft);
      expect(panel.openTool).not.toHaveBeenCalled();
      expect(held.pick).not.toHaveBeenCalled();
      held.loaded.set(true);
      fixture.detectChanges();
      expect(probe().disabled).toBeFalse();
    });

    it('is gone once the requirement has its points, so a Patzer cannot undo it', () => {
      fixture.componentRef.setInput('project', { ...project, requirements: [{ ...craft, currentPoints: 100 }] });
      fixture.detectChanges();
      expect(probe()).toBeNull();
      expect(text()).toContain('+ TaP*');
    });

    it('says when the character lacks the skill or an attribute', async () => {
      await fixture.componentInstance.roll({ ...craft, skill: 'Tippen' });
      expect(toast.show).toHaveBeenCalledWith('Katun hat „Tippen“ nicht.');
      held.picked.and.returnValue({ ...katun, attributes: [] });
      await fixture.componentInstance.roll(craft);
      expect(toast.show).toHaveBeenCalledWith('Für Mechanik fehlen Eigenschaften.');
      expect(rollSkill).not.toHaveBeenCalled();
    });
  });

  it('offers no changes to someone who may not edit', () => {
    fixture.componentRef.setInput('canEdit', false);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('button')).toBeNull();
  });
});
